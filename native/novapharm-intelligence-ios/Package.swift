// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "NovaPharmNativeCore",
    platforms: [.iOS(.v17), .macOS(.v12)],
    products: [.library(name: "NovaPharmNativeCore", targets: ["NovaPharmNativeCore"])],
    targets: [
        .target(name: "NovaPharmNativeCore", path: "App",
                exclude: ["Assets.xcassets", "NovaRootView.swift", "NovaPharmNativeApp.swift",
                          "NovaTheme.swift", "OfflineBookmark.swift", "NovaCountryDirectoryView.swift",
                          "USFdaSourcePreviewView.swift", "CognitoFDAAuthSession.swift",
                          "NovaGlobalDataCoverageView.swift", "GlobalDataMasterplan.json", "NovaEvaluationView.swift", "NovaPandoraFixtures.json", "NovaSupplyResearchView.swift", "SupplyResearchFixtures.json", "AtlasV3View.swift", "AtlasGoogleMapsSheet.swift", "AtlasV3Catalog.json", "AtlasV3Geography.json"],
                sources: ["WorkspaceCatalog.swift", "ReleasePolicy.swift", "CountryCatalog.swift",
                          "USFdaSourceCatalog.swift", "ProtectedFdaGateway.swift", "NovaResearchAnalytics.swift", "NovaEvaluationResearch.swift"]),
        .testTarget(name: "NovaPharmNativeCoreTests",
                    dependencies: ["NovaPharmNativeCore"], path: "CoreTests")
    ]
)
