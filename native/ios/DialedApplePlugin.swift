// DialedApplePlugin.swift
// Sign in with Apple for DIALED. The web app calls Capacitor.Plugins.DialedApple.signIn({ nonce }).
// Apple's identity token is then handed to Supabase (signInWithIdToken), which checks it with Apple.
// No passwords and no email codes.

import Foundation
import Capacitor
import AuthenticationServices
import CryptoKit

@objc(DialedApplePlugin)
public class DialedApplePlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "DialedApplePlugin"
    public let jsName = "DialedApple"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
    ]

    private var pending: CAPPluginCall?

    private func sha256(_ s: String) -> String {
        SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined()
    }

    @objc func signIn(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else { call.reject("Missing nonce"); return }
        if pending != nil { call.reject("A sign-in is already open"); return }
        pending = call
        DispatchQueue.main.async {
            let req = ASAuthorizationAppleIDProvider().createRequest()
            req.requestedScopes = [.fullName, .email]
            req.nonce = self.sha256(nonce)
            let c = ASAuthorizationController(authorizationRequests: [req])
            c.delegate = self
            c.presentationContextProvider = self
            c.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        bridge?.webView?.window ?? UIWindow()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let call = pending else { return }
        pending = nil
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = cred.identityToken, let token = String(data: tokenData, encoding: .utf8) else {
            call.reject("Apple didn’t return a sign-in token"); return
        }
        call.resolve([
            "identityToken": token,
            "user": cred.user,
            "email": cred.email ?? "",
            "givenName": cred.fullName?.givenName ?? "",
            "familyName": cred.fullName?.familyName ?? ""
        ])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let call = pending else { return }
        pending = nil
        let code = (error as? ASAuthorizationError)?.code
        if code == .canceled { call.reject("canceled", "CANCELED") } else { call.reject(error.localizedDescription, "FAILED") }
    }
}
