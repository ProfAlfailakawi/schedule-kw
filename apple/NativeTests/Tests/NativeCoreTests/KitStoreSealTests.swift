import XCTest
import CryptoKit
@testable import NativeKit

final class KitStoreSealTests: XCTestCase {
    private func dir() -> URL {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent("seal-" + UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }
    private func files(_ d: URL) -> [URL] {
        let e = FileManager.default.enumerator(at: d, includingPropertiesForKeys: nil)
        return (e?.allObjects as? [URL] ?? []).filter { $0.pathExtension == "json" }
    }

    func testFilesAreSealedAtRestAndStillRoundTrip() throws {
        let d = dir()
        let store = KitStore(namespace: "seal", directory: d); store.identity = "a"
        store.save(["secret": "SEALED-VALUE-12345"], key: "k")
        let raw = try Data(contentsOf: try XCTUnwrap(files(d).first))
        let text = String(decoding: raw, as: UTF8.self)
        XCTAssertFalse(text.contains("SEALED-VALUE-12345")); XCTAssertFalse(text.contains("payload"))
        XCTAssertEqual(store.load([String: String].self, key: "k")?.value["secret"], "SEALED-VALUE-12345")
    }

    func testAnotherKeyCannotReadAndAPlainFileIsAMissThatGoes() throws {
        let d = dir()
        let a = KitStore(namespace: "kp", directory: d, keyProvider: { SymmetricKey(data: Data(repeating: 1, count: 32)) }); a.identity = "a"
        a.save(7, key: "k")
        let b = KitStore(namespace: "kp", directory: d, keyProvider: { SymmetricKey(data: Data(repeating: 2, count: 32)) }); b.identity = "a"
        XCTAssertNil(b.load(Int.self, key: "k"))
        XCTAssertTrue(files(d).isEmpty, "an unreadable file is removed")
        a.save(8, key: "k")
        let url = try XCTUnwrap(files(d).first)
        try Data(#"{"savedAt":1700000000,"payload":8}"#.utf8).write(to: url)
        XCTAssertNil(a.load(Int.self, key: "k"))
        XCTAssertTrue(files(d).isEmpty)
    }
}
