// DialedScanPlugin.swift
// Full-screen QR scanner for adding friends (Compete → Add friends → Scan).
// The web app calls Capacitor.Plugins.DialedScan.scan() and gets back { value } or { cancelled: true }.
// Uses only AVFoundation, so there is no extra SDK. Camera permission text: NSCameraUsageDescription.

import Foundation
import UIKit
import AVFoundation
import Capacitor

@objc(DialedScanPlugin)
public class DialedScanPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DialedScanPlugin"
    public let jsName = "DialedScan"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise)
    ]

    @objc func scan(_ call: CAPPluginCall) {
        let start = { [weak self] in
            DispatchQueue.main.async {
                guard let self = self, let presenter = self.bridge?.viewController else {
                    call.reject("No screen to show the scanner on"); return
                }
                let vc = DialedScanViewController()
                vc.onFinish = { value in
                    if let v = value { call.resolve(["value": v]) } else { call.resolve(["cancelled": true]) }
                }
                vc.modalPresentationStyle = .fullScreen
                presenter.present(vc, animated: true)
            }
        }
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: start()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { ok in
                if ok { start() } else { call.resolve(["denied": true]) }
            }
        default: call.resolve(["denied": true])
        }
    }
}

final class DialedScanViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    var onFinish: ((String?) -> Void)?
    private let session = AVCaptureSession()
    private var preview: AVCaptureVideoPreviewLayer?
    private var done = false
    private let frame = UIView()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        if let device = AVCaptureDevice.default(for: .video),
           let input = try? AVCaptureDeviceInput(device: device),
           session.canAddInput(input) {
            session.addInput(input)
            let output = AVCaptureMetadataOutput()
            if session.canAddOutput(output) {
                session.addOutput(output)
                output.setMetadataObjectsDelegate(self, queue: DispatchQueue.main)
                if output.availableMetadataObjectTypes.contains(.qr) { output.metadataObjectTypes = [.qr] }
            }
            let layer = AVCaptureVideoPreviewLayer(session: session)
            layer.videoGravity = .resizeAspectFill
            view.layer.addSublayer(layer)
            preview = layer
        }

        frame.layer.borderColor = UIColor.white.cgColor
        frame.layer.borderWidth = 2
        frame.layer.cornerRadius = 18
        view.addSubview(frame)

        let title = UILabel()
        title.text = "Scan a DIALED code"
        title.textColor = .white
        title.font = UIFont.systemFont(ofSize: 20, weight: .bold)
        title.textAlignment = .center
        title.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(title)

        let hint = UILabel()
        hint.text = "Point your camera at a friend’s code"
        hint.textColor = UIColor(white: 1, alpha: 0.75)
        hint.font = UIFont.systemFont(ofSize: 15)
        hint.textAlignment = .center
        hint.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(hint)

        let close = UIButton(type: .system)
        close.setTitle("Cancel", for: .normal)
        close.setTitleColor(.white, for: .normal)
        close.titleLabel?.font = UIFont.systemFont(ofSize: 17, weight: .semibold)
        close.backgroundColor = UIColor(white: 1, alpha: 0.14)
        close.layer.cornerRadius = 22
        close.translatesAutoresizingMaskIntoConstraints = false
        close.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)
        view.addSubview(close)

        NSLayoutConstraint.activate([
            title.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
            title.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            title.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
            hint.topAnchor.constraint(equalTo: title.bottomAnchor, constant: 8),
            hint.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            hint.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
            close.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -24),
            close.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            close.widthAnchor.constraint(equalToConstant: 140),
            close.heightAnchor.constraint(equalToConstant: 44)
        ])
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview?.frame = view.bounds
        let side = min(view.bounds.width, view.bounds.height) * 0.66
        frame.frame = CGRect(x: (view.bounds.width - side) / 2, y: (view.bounds.height - side) / 2, width: side, height: side)
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        if preview == nil { finish(nil); return }
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in self?.session.startRunning() }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        if session.isRunning { session.stopRunning() }
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput metadataObjects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard !done,
              let obj = metadataObjects.first as? AVMetadataMachineReadableCodeObject,
              let value = obj.stringValue, !value.isEmpty else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        finish(value)
    }

    @objc private func cancelTapped() { finish(nil) }

    private func finish(_ value: String?) {
        if done { return }
        done = true
        if session.isRunning { session.stopRunning() }
        let cb = onFinish
        onFinish = nil
        dismiss(animated: true) { cb?(value) }
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}
