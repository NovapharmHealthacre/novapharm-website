import XCTest

/// Native on-device UI tests. Do not change protected runtime flags to make these pass.
final class NovaPharmNativeUITests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    @MainActor
    func testUnifiedResearchRegisterLoadsAllOfflineRequirements() throws {
        let app = XCUIApplication()
        app.launch()
        let link = app.buttons["novapharm.intelligence.ai-research"]
        for _ in 0..<5 where !link.isHittable { app.swipeUp() }
        XCTAssertTrue(link.waitForExistence(timeout: 15))
        link.tap()
        XCTAssertTrue(app.navigationBars["AI & Science Research"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["novapharm.research-register.count"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["novapharm.research-register.count"].label.contains("40 of 40"))
        XCTAssertFalse(app.staticTexts["novapharm.research-register.unavailable"].exists)
    }

    @MainActor
    func testNativeTabsAndGatedWorkspaceNavigation() throws {
        let app = XCUIApplication()
        app.launch()

        XCTAssertTrue(app.navigationBars["Intelligence"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.tabBars.buttons["Intelligence"].exists)
        XCTAssertTrue(app.tabBars.buttons["Portal"].exists)
        XCTAssertTrue(app.tabBars.buttons["Distribution"].exists)
        XCTAssertTrue(app.tabBars.buttons["Saved"].exists)

        app.tabBars.buttons["Portal"].tap()
        XCTAssertTrue(app.navigationBars["Customer Portal"].waitForExistence(timeout: 10))
        let dashboard = app.buttons["novapharm.workspace.customer-portal:dashboard"]
        XCTAssertTrue(dashboard.waitForExistence(timeout: 10))
        dashboard.tap()
        XCTAssertTrue(app.navigationBars["Dashboard"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts["No operational action is available in this preview."].exists)

        app.tabBars.buttons["Distribution"].tap()
        XCTAssertTrue(app.navigationBars["Distribution"].waitForExistence(timeout: 10))
        let inventory = app.buttons["novapharm.workspace.distribution:inventory"]
        XCTAssertTrue(inventory.waitForExistence(timeout: 10))
        inventory.tap()
        XCTAssertTrue(app.navigationBars["Inventory"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts["No operational action is available in this preview."].exists)
    }

    @MainActor
    func testModuleChartExposesAccessibleSourceAlignedSummary() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.navigationBars["Intelligence"].waitForExistence(timeout: 15))

        let chart = app.descendants(matching: .any)["novapharm.intelligence.modules-chart"]
        for _ in 0..<5 where !chart.isHittable { app.swipeUp() }
        XCTAssertTrue(chart.waitForExistence(timeout: 10),
            "Native Charts must expose an accessible, independently locatable chart element")
        XCTAssertTrue(chart.label.contains("Intelligence 22"),
            "Spoken chart summary must include the 22 source-catalogued Intelligence workspaces")
        XCTAssertTrue(chart.label.contains("Customer Portal 10"),
            "Spoken chart summary must include ten source-catalogued Portal workspaces")
        XCTAssertTrue(chart.label.contains("Distribution 9"),
            "Spoken chart summary must include nine source-catalogued Distribution workspaces")
        XCTAssertTrue(app.staticTexts["These are source catalogue counts, not live operational KPIs."].exists,
            "The research-only context must remain visible beside the chart")
    }

    @MainActor
    func testCountryDirectoryAndOfflineRights() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.navigationBars["Intelligence"].waitForExistence(timeout: 15))

        let directoryLink = app.buttons["novapharm.intelligence.countries"]
        for _ in 0..<5 where !directoryLink.isHittable {
            app.swipeUp()
        }
        XCTAssertTrue(directoryLink.waitForExistence(timeout: 15))
        XCTAssertTrue(directoryLink.isHittable, "Country directory must be interactable")
        directoryLink.tap()

        XCTAssertTrue(app.navigationBars["Countries"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.descendants(matching: .any)["novapharm.countries.readonly-notice"].exists)
        // Lazy List elements can exist without having a stable on-screen tap target.
        // Use the actual directory search to isolate Algeria before exercising navigation.
        let search = app.textFields["novapharm.countries.search"]
        XCTAssertTrue(search.waitForExistence(timeout: 15))
        for _ in 0..<5 where !search.isHittable { app.swipeUp() }
        XCTAssertTrue(search.isHittable, "Country search must be interactable")
        search.tap()
        search.typeText("Algeria")
        let count = app.descendants(matching: .any)["novapharm.countries.count"]
        XCTAssertTrue(count.waitForExistence(timeout: 15))
        // LabeledContent may expose its count as a value or in the combined label.
        // Wait for an exact numeric token, never a substring of 101 or 10.
        let oneResult = NSPredicate { _, _ in
            guard count.exists else { return false }
            if let value = count.value as? String, !value.isEmpty {
                let numbers = value.split(whereSeparator: { !$0.isNumber }).map(String.init)
                if !numbers.isEmpty { return numbers == ["1"] }
            }
            let numbers = count.label.split(whereSeparator: { !$0.isNumber }).map(String.init)
            return numbers == ["1"]
        }
        XCTAssertEqual(
            XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: oneResult, object: nil)], timeout: 15),
            .completed,
            "Algeria search must return exactly one scope"
        )
        search.typeText("\n")
        let algeria = app.buttons["novapharm.country.DZ"]
        XCTAssertTrue(algeria.waitForExistence(timeout: 15))
        for _ in 0..<5 where !algeria.isHittable {
            app.swipeUp()
        }
        XCTAssertTrue(algeria.isHittable, "Algeria must be a visible actionable search result")
        algeria.tap()
        XCTAssertTrue(app.navigationBars["Algeria"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.descendants(matching: .any)["novapharm.country.live-status"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.descendants(matching: .any)["novapharm.country.rights-status"].exists)
    }

    @MainActor
    func testOfflineCountryFiltersKeepUnapprovedCoverageDistinct() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.navigationBars["Intelligence"].waitForExistence(timeout: 15))

        let directory = app.buttons["novapharm.intelligence.countries"]
        for _ in 0..<5 where !directory.isHittable { app.swipeUp() }
        XCTAssertTrue(directory.waitForExistence(timeout: 10))
        directory.tap()
        XCTAssertTrue(app.navigationBars["Countries"].waitForExistence(timeout: 10))

        // Exercise real native SwiftUI segmented controls and actual list contents.
        // These are offline publisher research categories, NOT validated data rights.
        let research = app.buttons["Research"]
        let candidates = app.buttons["Candidates"]
        let count = app.descendants(matching: .any)["novapharm.countries.count"]
        XCTAssertTrue(research.waitForExistence(timeout: 10))
        XCTAssertTrue(candidates.exists)
        XCTAssertTrue(count.waitForExistence(timeout: 10),
            "Country filter must expose its accessible count")
        XCTAssertTrue(count.label.contains("101"),
            "Unfiltered directory must report all 101 offline scopes")
        research.tap()
        XCTAssertTrue(count.label.contains("24"),
            "Research coverage must identify exactly 24 geography-only scopes")
        XCTAssertTrue(app.buttons["novapharm.country.BW"].waitForExistence(timeout: 10),
            "Botswana is a geography-only research scope")
        XCTAssertFalse(app.buttons["novapharm.country.DZ"].exists,
            "Algeria has candidate references and must not appear in research-only coverage")

        candidates.tap()
        XCTAssertTrue(count.label.contains("77"),
            "Candidate coverage must identify exactly 77 unapproved publisher-reference scopes")
        XCTAssertTrue(app.buttons["novapharm.country.DZ"].waitForExistence(timeout: 10),
            "Algeria is a source-candidate scope")
        XCTAssertFalse(app.buttons["novapharm.country.BW"].exists,
            "Geography-only Botswana must not be shown as a publisher candidate")

        app.buttons["novapharm.country.DZ"].tap()
        XCTAssertTrue(app.navigationBars["Algeria"].waitForExistence(timeout: 10))
        let rights = app.descendants(matching: .any)["novapharm.country.rights-status"]
        XCTAssertTrue(rights.waitForExistence(timeout: 10),
            "Rights must be exposed to assistive technology")
        XCTAssertTrue(rights.label.contains("Not reviewed")
            || (rights.value as? String)?.contains("Not reviewed") == true,
            "Publisher rights must remain unapproved in the native candidate")

        let publication = app.descendants(matching: .any)["novapharm.country.live-status"]
        XCTAssertTrue(publication.waitForExistence(timeout: 10),
            "Customer publication status must be accessible")
        XCTAssertTrue(publication.label.contains("Disabled")
            || (publication.value as? String)?.contains("Disabled") == true,
            "Offline candidate must not imply customer release")
    }

    @MainActor
    func testSavedShortcutPersistsAcrossAppRelaunchAndCanBeDeleted() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.navigationBars["Intelligence"].waitForExistence(timeout: 15))
        app.tabBars.buttons["Portal"].tap()
        XCTAssertTrue(app.navigationBars["Customer Portal"].waitForExistence(timeout: 10))
        let dashboard = app.buttons["novapharm.workspace.customer-portal:dashboard"]
        XCTAssertTrue(dashboard.waitForExistence(timeout: 10))
        XCTAssertTrue(dashboard.wait(for: \.isHittable, toEqual: true, timeout: 10))
        dashboard.tap()
        XCTAssertTrue(app.navigationBars["Dashboard"].waitForExistence(timeout: 10))

        let toggle = app.buttons["novapharm.bookmark.toggle"]
        XCTAssertTrue(toggle.waitForExistence(timeout: 10))
        if toggle.label == "Remove saved shortcut" {
            toggle.tap() // Clear any stale local test state before re-saving.
        }
        XCTAssertEqual(toggle.label, "Save module shortcut")
        toggle.tap()
        XCTAssertEqual(toggle.label, "Remove saved shortcut")
        app.tabBars.buttons["Saved"].tap()

        let savedLink = app.buttons["novapharm.saved.customer-portal:dashboard"]
        XCTAssertTrue(savedLink.waitForExistence(timeout: 10))

        // Simulates a process restart; checks local SwiftData bookmark persistence, not CloudKit.
        app.terminate()
        app.launch()
        app.tabBars.buttons["Saved"].tap()
        XCTAssertTrue(savedLink.waitForExistence(timeout: 10))
        XCTAssertTrue(app.navigationBars["Saved"].waitForExistence(timeout: 10))
        XCTAssertTrue(savedLink.wait(for: \.isHittable, toEqual: true, timeout: 10))
        savedLink.tap()
        XCTAssertTrue(app.navigationBars["Dashboard"].waitForExistence(timeout: 10))
        let remove = app.buttons["novapharm.bookmark.toggle"]
        XCTAssertTrue(remove.waitForExistence(timeout: 10))
        XCTAssertEqual(remove.label, "Remove saved shortcut")
        remove.tap()
        XCTAssertEqual(remove.label, "Save module shortcut")
        // Return to the actual Saved list, not an already selected tab whose
        // re-selection behaviour varies across iOS versions.
        let back = app.navigationBars["Dashboard"].buttons["Saved"]
        XCTAssertTrue(back.waitForExistence(timeout: 10))
        back.tap()
        XCTAssertTrue(app.navigationBars["Saved"].waitForExistence(timeout: 10))
        XCTAssertFalse(savedLink.exists)
    }
}
