// ContentView.swift
// Minimal SwiftUI screen wired to ZkLoginManager.

import SwiftUI

struct ContentView: View {
    @StateObject private var zk = ZkLoginManager()

    var body: some View {
        VStack(spacing: 24) {
            Text("Sui Mobile · Day 1")
                .font(.largeTitle.bold())
                .padding(.top, 60)

            if zk.address == nil {
                Spacer()
                Text("Sign in with Google to derive your Sui address.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 24)

                Button {
                    Task { await zk.signIn() }
                } label: {
                    if zk.isLoading {
                        ProgressView()
                    } else {
                        Text("Continue with Google")
                            .padding(.horizontal, 24)
                            .padding(.vertical, 12)
                    }
                }
                .buttonStyle(.borderedProminent)
                .padding(.top, 16)
                Spacer()
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    Text("YOUR SUI ADDRESS")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .kerning(1.5)
                    Text(shortAddress(zk.address!))
                        .font(.system(.body, design: .monospaced))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 24)

                VStack(alignment: .leading, spacing: 4) {
                    Text("BALANCE")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .kerning(1.5)
                    Text(String(format: "%.4f SUI", zk.balance))
                        .font(.system(size: 36, weight: .bold))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 24)

                Button {
                    Task { await zk.sendToSelf() }
                } label: {
                    if zk.isLoading {
                        ProgressView()
                    } else {
                        Text("Send 0.001 SUI to yourself")
                            .padding(.horizontal, 16)
                            .padding(.vertical, 8)
                    }
                }
                .buttonStyle(.borderedProminent)

                Spacer()
            }

            if let err = zk.errorMessage {
                Text(err)
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .padding(.bottom, 24)
            }
        }
    }

    private func shortAddress(_ addr: String) -> String {
        guard addr.count > 14 else { return addr }
        let prefix = addr.prefix(8)
        let suffix = addr.suffix(6)
        return "\(prefix)…\(suffix)"
    }
}

#Preview {
    ContentView()
}
