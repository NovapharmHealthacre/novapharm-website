import XCTest

final class NovaSupplyResearchUITests: XCTestCase {
    @MainActor
    func testSupplyResearchSyntheticNoticeAndCalculator() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.navigationBars["Intelligence"].waitForExistence(timeout: 15))
        let link = app.buttons["novapharm.intelligence.supply-research"]
        for _ in 0..<6 where !link.isHittable { app.swipeUp() }
        XCTAssertTrue(link.waitForExistence(timeout: 10))
        XCTAssertTrue(link.wait(for: \.isHittable, toEqual: true, timeout: 10))
        link.tap()
        XCTAssertTrue(app.navigationBars["Supply research"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.descendants(matching: .any)["novapharm.supply.synthetic-notice"].waitForExistence(timeout: 10))
        let slider = app.sliders["novapharm.supply.units"]
        for _ in 0..<3 where !slider.isHittable { app.swipeUp() }
        XCTAssertTrue(slider.waitForExistence(timeout: 10))
        XCTAssertTrue(app.descendants(matching: .any)["novapharm.supply.unit-cost"].exists)
    }
}
