// ZkLoginManager.swift
// Centralized zkLogin state + actions for a SwiftUI iOS app.
//
// Requires:
//   - https://github.com/opendive/suikit (Sui Swift SDK)
//   - https://github.com/google/GoogleSignIn-iOS
//
// Add your Google iOS Client ID to Info.plist as GIDClientID.

import Foundation
import SuiKit
import GoogleSignIn

@MainActor
class ZkLoginManager: ObservableObject {

    // MARK: - Published state

    @Published var address: String?
    @Published var balance: Double = 0
    @Published var isLoading = false
    @Published var errorMessage: String?

    // MARK: - Private state

    private var ephemeralKeypair: Ed25519Keypair?
    private var jwt: String?
    private var salt: String?
    private var maxEpoch: UInt64?
    private var randomness: String?
    private var zkProof: ZkLoginProof?

    private let provider = SuiProvider(connection: TestnetConnection())
    private let proverURL = URL(string: "https://prover-dev.mystenlabs.com/v1")!

    // MARK: - Sign in

    func signIn() async {
        isLoading = true
        defer { isLoading = false }

        do {
            // Step 1: ephemeral keypair
            let keypair = try Ed25519Keypair()
            ephemeralKeypair = keypair

            // Step 2: maxEpoch + nonce
            let systemState = try await provider.getLatestSuiSystemState()
            let epoch = systemState.epoch + 2
            maxEpoch = epoch

            let rand = ZkLogin.generateRandomness()
            randomness = rand

            let nonce = try ZkLogin.generateNonce(
                publicKey: keypair.publicKey,
                maxEpoch: epoch,
                randomness: rand
            )

            // Step 3: Google sign-in with nonce
            guard let presentingVC = UIApplication.shared
                .connectedScenes
                .compactMap({ ($0 as? UIWindowScene)?.windows.first?.rootViewController })
                .first
            else {
                throw NSError(domain: "no presenter", code: 0)
            }

            let signInResult = try await GIDSignIn.sharedInstance.signIn(
                withPresenting: presentingVC,
                hint: nil,
                additionalScopes: ["openid", "email"],
                nonce: nonce
            )

            guard let idToken = signInResult.user.idToken?.tokenString else {
                throw NSError(domain: "no id_token", code: 0)
            }
            jwt = idToken

            // Step 4: derive Sui address
            var userSalt = UserDefaults.standard.string(forKey: "sui_salt")
            if userSalt == nil {
                userSalt = ZkLogin.generateRandomness()
                UserDefaults.standard.set(userSalt, forKey: "sui_salt")
            }
            salt = userSalt

            let suiAddress = try ZkLogin.jwtToAddress(jwt: idToken, salt: userSalt!)
            address = suiAddress

            // Step 5: get ZK proof from prover
            let extendedKey = ZkLogin.getExtendedEphemeralPublicKey(keypair.publicKey)
            let proofRequest = ZkLoginProofRequest(
                jwt: idToken,
                extendedEphemeralPublicKey: extendedKey,
                maxEpoch: epoch,
                jwtRandomness: rand,
                salt: userSalt!,
                keyClaimName: "sub"
            )

            var request = URLRequest(url: proverURL)
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(proofRequest)

            let (data, _) = try await URLSession.shared.data(for: request)
            zkProof = try JSONDecoder().decode(ZkLoginProof.self, from: data)

            // Step 6: fund from testnet faucet
            try await fundFromFaucet(address: suiAddress)

            // Step 7: refresh balance
            await refreshBalance()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    // MARK: - Send 0.001 SUI to yourself

    func sendToSelf() async {
        guard let suiAddress = address,
              let keypair = ephemeralKeypair,
              let proof = zkProof,
              let salt = salt,
              let jwt = jwt,
              let maxEpoch = maxEpoch
        else { return }

        isLoading = true
        defer { isLoading = false }

        do {
            var tx = try TransactionBlock()
            tx.setSender(sender: suiAddress)
            tx.setGasBudget(budget: 10_000_000)

            let coin = try tx.splitCoin(coin: tx.gas, amounts: [tx.pure(value: .number(1_000_000))])
            try tx.transferObject(objects: [coin], address: suiAddress)

            // Sign with ephemeral key + wrap as zkLogin signature
            let bytes = try await tx.build(provider: provider)
            let signature = try keypair.signTransactionBlock(bytes)

            let zkLoginSig = try ZkLogin.wrapSignature(
                userSignature: signature,
                proof: proof,
                jwt: jwt,
                salt: salt,
                maxEpoch: maxEpoch
            )

            let result = try await provider.executeTransactionBlock(
                transactionBlock: bytes,
                signature: zkLoginSig
            )
            print("Submitted: \(result.digest)")

            await refreshBalance()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    // MARK: - Helpers

    private func fundFromFaucet(address: String) async throws {
        let url = URL(string: "https://faucet.testnet.sui.io/v2/gas")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "FixedAmountRequest": ["recipient": address]
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        _ = try await URLSession.shared.data(for: request)
    }

    private func refreshBalance() async {
        guard let addr = address else { return }
        do {
            let bal = try await provider.getBalance(owner: addr)
            balance = Double(bal.totalBalance) ?? 0 / 1_000_000_000
        } catch {
            print("Balance fetch failed: \(error)")
        }
    }
}
