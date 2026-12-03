import SwiftUI
import Foundation
import UIKit

private struct AtlasCountry: Decodable, Identifiable {
    let id: String
    let name: String
    let iso2: String
    let lat: Double
    let lon: Double
    let region: String
    let aliases: String
}

private struct AtlasLayer: Decodable, Identifiable {
    let name: String
    let heading: String
    let metric: String
    let question: String
    let drivers: [String]
    let color: String
    let kind: String
    var id: String { name }
    var mapColor: Color {
        guard color.count == 7, color.hasPrefix("#"), let rgb = UInt32(color.dropFirst(), radix: 16) else {
            return Color(red: 37.0 / 255, green: 70.0 / 255, blue: 216.0 / 255)
        }
        return Color(red: Double((rgb >> 16) & 255) / 255,
                     green: Double((rgb >> 8) & 255) / 255,
                     blue: Double(rgb & 255) / 255)
    }
    var symbol: String {
        let name: String
        switch kind {
        case "choropleth": name = "chart.line.uptrend.xyaxis"
        case "bubble": name = "pills"
        case "diamond": name = "stethoscope"
        case "bar": name = "creditcard"
        case "network": name = "shippingbox"
        case "square": name = "checkmark.shield"
        case "rings": name = "testtube.2"
        case "risk": name = "exclamationmark.triangle"
        default: name = "globe"
        }
        return UIImage(systemName: name) == nil ? "globe" : name
    }
}

private struct AtlasCatalog: Decodable {
    let countries: [AtlasCountry]
    let therapies: [String]
    let layers: [AtlasLayer]
    static func load() -> Self? {
        guard let url = Bundle.main.url(forResource: "AtlasV3Catalog", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }
}

private struct AtlasShape {
    let id: String
    let polygons: [[[[Double]]]]
    static func load() -> [Self] {
        guard let url = Bundle.main.url(forResource: "AtlasV3Geography", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let entries = (try? JSONSerialization.jsonObject(with: data)) as? [[Any]] else { return [] }
        return entries.compactMap { entry in
            guard entry.count == 3, let id = entry[0] as? String,
                  let polygons = entry[2] as? [[[[Double]]]] else { return nil }
            return Self(id: id, polygons: polygons)
        }
    }
}

private struct AtlasLocalCity: Decodable, Identifiable {
    let id: String
    let country: String
    let region: String
    let name: String
    let lat: Double
    let lon: Double
}

private struct AtlasLocalFacility: Decodable, Identifiable {
    let id: String
    let city: String
    let name: String
    let type: String
    let lat: Double
    let lon: Double
    let address: String
    let owner: String
    let source: String
}

private struct AtlasLocalDirectory: Decodable {
    let cities: [AtlasLocalCity]
    let facilities: [AtlasLocalFacility]
    static func load() -> Self? {
        guard let url = Bundle.main.url(forResource: "AtlasGeographicDirectory", withExtension: "json"),
              let data = try? Data(contentsOf: url), data.count <= 1_000_000,
              let value = try? JSONDecoder().decode(Self.self, from: data),
              Set(value.cities.map(\.id)).count == value.cities.count,
              Set(value.facilities.map(\.id)).count == value.facilities.count,
              value.cities.allSatisfy({ $0.lat.isFinite && $0.lon.isFinite && abs($0.lat) <= 90 && abs($0.lon) <= 180 }),
              value.facilities.allSatisfy({ facility in value.cities.contains(where: { $0.id == facility.city }) && facility.lat.isFinite && facility.lon.isFinite && abs(facility.lat) <= 90 && abs(facility.lon) <= 180 }) else { return nil }
        return value
    }
}

struct AtlasV3View: View {
    private let catalog = AtlasCatalog.load()
    private let shapes = AtlasShape.load()
    private let localDirectory = AtlasLocalDirectory.load()
    @State private var localLevel = "global"
    @State private var regionID = ""
    @State private var cityID = ""
    @State private var institutionType = "All"
    @State private var facilityID = ""
    @State private var countryID = "GBR"
    @State private var countryQuery = ""
    @State private var therapyQuery = ""
    @State private var therapy = "All therapeutic areas"
    @State private var layerIndex = 0
    @State private var zoom = 1.0
    @State private var showCountries = false
    @State private var showTherapies = false
    @State private var hypothesis = ""
    @State private var nextAction = ""
    @State private var reviewed = Set<String>()
    @State private var night = false
    @State private var overlay = true
    #if canImport(GoogleMaps)
    @State private var embeddedMaps = false
    #endif
    @Environment(\.openURL) private var openURL
    private let accent = Color(red: 37.0 / 255, green: 70.0 / 255, blue: 216.0 / 255)

    var body: some View {
        ScrollView {
            if let catalog, let country = catalog.countries.first(where: { $0.id == countryID }),
               catalog.layers.indices.contains(layerIndex) {
                let layer = catalog.layers[layerIndex]
                let marketCities = localDirectory?.cities.filter { $0.country == country.id } ?? []
                let regions = Array(Set(marketCities.map(\.region))).sorted()
                let scopedCities = marketCities.filter { regionID.isEmpty || $0.region == regionID }
                let city = localLevel == "global" ? nil : scopedCities.first(where: { $0.id == cityID })
                let institutions = localDirectory?.facilities.filter { $0.city == city?.id && (institutionType == "All" || $0.type == institutionType) } ?? []
                let institution = localLevel == "facility" ? institutions.first(where: { $0.id == facilityID }) : nil
                let focusName = institution?.name ?? city?.name ?? country.name
                let focusLat = institution?.lat ?? city?.lat ?? country.lat
                let focusLon = institution?.lon ?? city?.lon ?? country.lon
                VStack(alignment: .leading, spacing: 18) {
                    Text("ATLAS / GLOBAL HEALTHCARE INTELLIGENCE").font(.caption.weight(.semibold)).foregroundStyle(accent)
                    Text("The world, in perspective.").font(.largeTitle.weight(.semibold))
                    Text("MAPS EDITION · Evidence-only research. No verified global market metrics or live pharmaceutical feeds.").font(.subheadline).foregroundStyle(.secondary)
                    Button { showCountries = true } label: {
                        VStack(alignment: .leading) {
                            Text("Country or territory · \(catalog.countries.count)").font(.caption).foregroundStyle(.secondary)
                            Text(country.name).font(.title3.weight(.medium))
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.bordered)
                    Button { showTherapies = true } label: {
                        VStack(alignment: .leading) {
                            Text("Therapeutic area · \(catalog.therapies.count)").font(.caption).foregroundStyle(.secondary)
                            Text(therapy)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.bordered)
                    Picker("Intelligence layer", selection: $layerIndex) {
                        ForEach(catalog.layers.indices, id: \.self) { index in
                            Label(catalog.layers[index].name, systemImage: catalog.layers[index].symbol).tag(index)
                        }
                    }.pickerStyle(.menu)
                    NovaGlobalDataCoverageView(iso2: country.iso2)
                        .accessibilityIdentifier("novapharm.atlas.source-coverage")
                    Picker("Geographic scale", selection: $localLevel) {
                        Text("Global").tag("global")
                        Text("Regional").tag("national")
                        Text("Institution").tag("facility")
                    }.pickerStyle(.menu)
                    if localLevel != "global" {
                        Picker("Region", selection: $regionID) {
                            Text("All represented regions").tag("")
                            ForEach(regions, id: \.self) { Text($0).tag($0) }
                        }.pickerStyle(.menu)
                        Picker("Reference city", selection: $cityID) {
                            Text("Select a city").tag("")
                            ForEach(scopedCities) { Text($0.name).tag($0.id) }
                        }.pickerStyle(.menu)
                        Text(scopedCities.isEmpty ? "No reference cities in this scope; coverage unknown." : "\(scopedCities.count) reference cities · not complete administrative coverage.").font(.caption)
                    }
                    if localLevel == "facility" {
                        Picker("Institution type", selection: $institutionType) {
                            ForEach(["All", "Hospital", "Research", "Pharmacy", "Manufacturer", "Logistics"], id: \.self) { Text($0).tag($0) }
                        }.pickerStyle(.menu)
                        Picker("Institution", selection: $facilityID) {
                            Text("Select an institution").tag("")
                            ForEach(institutions) { Text($0.name).tag($0.id) }
                        }.pickerStyle(.menu).disabled(city == nil)
                        if let institution {
                            Text(institution.name).font(.headline)
                            Text(institution.type + " · " + institution.address)
                            Text(institution.owner)
                            if let url = URL(string: institution.source), url.scheme == "https" { Link("Official institution source", destination: url) }
                            Text("Source-linked identity only; institution analytics not admitted.").font(.caption)
                        } else {
                            Text(city == nil ? "Select a city first." : "No institution selected; absence of a record is not evidence of absence.").font(.caption)
                        }
                    }
                    Text("Selected reference: " + focusName).font(.headline)
                    map(country: country, layer: layer)
                    HStack {
                        Button("Zoom out") { zoom = max(1, zoom / 1.5) }
                        Button("World") { zoom = 1 }
                        Button("Zoom in") { zoom = min(12, zoom * 1.5) }
                    }.buttonStyle(.bordered)
                    HStack {
                        Toggle("Night", isOn: $night)
                        Toggle("Overlay", isOn: $overlay)
                    }.toggleStyle(.button)
                    Button("Market detail") { zoom = 4 }.buttonStyle(.bordered)
                    Button("Explore in Google Maps") {
                        var target = URLComponents(string: "https://www.google.com/maps/search/")
                        target?.queryItems = [URLQueryItem(name: "api", value: "1"), URLQueryItem(name: "query", value: "\(focusLat),\(focusLon)")]
                        if let url = target?.url { openURL(url) }
                    }.buttonStyle(.bordered)
                    #if canImport(GoogleMaps)
                    Button("Open embedded Google Maps") { embeddedMaps = true }.buttonStyle(.bordered)
                    .sheet(isPresented: $embeddedMaps) {
                        AtlasGoogleMapsSheet(name: focusName, latitude: focusLat, longitude: focusLon)
                    }
                    #endif
                    Text("External Maps opens the selected public reference coordinate only. The offline map retains country boundaries. No device location requested.").font(.caption).foregroundStyle(.secondary)
                    Text("Natural Earth · equal-sized scope markers identify selection, not observed values or measured intensity.").font(.caption).foregroundStyle(.secondary)
                    Divider()
                    Label(layer.name.uppercased(), systemImage: layer.symbol).font(.caption.weight(.semibold)).symbolRenderingMode(.monochrome).foregroundStyle(accent)
                    Text(layer.heading).font(.title2.weight(.semibold))
                    Text(layer.question)
                    Text("\(layer.metric): Not available").font(.headline)
                    Text("Accepted comparable observations are required before displaying a score or forecast.").foregroundStyle(.secondary)
                    ForEach(layer.drivers, id: \.self) { driver in
                        Label(driver + " · evidence required", systemImage: "circle")
                    }
                    Divider()
                    Text("PANDORA / DECISION WORKSPACE").font(.caption).foregroundStyle(accent)
                    Text("From insight to conviction.").font(.title2.weight(.semibold))
                    Text("01 / Frame").font(.headline)
                    TextField("Working hypothesis", text: $hypothesis, axis: .vertical).textFieldStyle(.roundedBorder)
                    Text("02 / Investigate").font(.headline)
                    ForEach(layer.drivers, id: \.self) { driver in
                        Button {
                            if reviewed.contains(driver) { reviewed.remove(driver) } else { reviewed.insert(driver) }
                        } label: { Label(driver, systemImage: reviewed.contains(driver) ? "checkmark.circle.fill" : "circle") }
                            .buttonStyle(.plain)
                            .accessibilityAddTraits(reviewed.contains(driver) ? .isSelected : [])
                    }
                    ProgressView(value: Double(reviewed.count), total: Double(max(1, layer.drivers.count)))
                    Text("\(reviewed.count) / \(layer.drivers.count) self-reviewed topics · not verified evidence").font(.caption)
                    Text("03 / Decide · Evidence not admitted").font(.headline)
                    TextField("Next action", text: $nextAction, axis: .vertical).textFieldStyle(.roundedBorder)
                    Text("Local in-memory research notes only. Not a recommendation or saved dossier.").font(.caption).foregroundStyle(.secondary)
                }.padding()
                .onChange(of: countryID) { _, _ in regionID = ""; cityID = ""; facilityID = ""; institutionType = "All"; resetDecision() }
                .onChange(of: localLevel) { _, _ in resetDecision() }
                .onChange(of: regionID) { _, _ in cityID = ""; facilityID = ""; resetDecision() }
                .onChange(of: cityID) { _, _ in facilityID = ""; resetDecision() }
                .onChange(of: institutionType) { _, _ in facilityID = ""; resetDecision() }
                .onChange(of: facilityID) { _, _ in resetDecision() }
                .onChange(of: therapy) { _, _ in resetDecision() }
                .onChange(of: layerIndex) { _, _ in resetDecision() }
                .sheet(isPresented: $showCountries) {
                    NavigationStack {
                        List(catalog.countries.filter { countryQuery.isEmpty || ($0.name + " " + $0.id + " " + $0.iso2 + " " + $0.aliases).localizedCaseInsensitiveContains(countryQuery) }) { item in
                            Button(item.name + " · " + item.iso2) { countryID = item.id; showCountries = false }
                        }.searchable(text: $countryQuery, prompt: "Country, code or alias").navigationTitle("Select market")
                            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { showCountries = false } } }
                    }
                }
                .sheet(isPresented: $showTherapies) {
                    NavigationStack {
                        List(catalog.therapies.filter { therapyQuery.isEmpty || $0.localizedCaseInsensitiveContains(therapyQuery) }, id: \.self) { item in
                            Button(item) { therapy = item; showTherapies = false }
                        }.searchable(text: $therapyQuery, prompt: "Therapy, ATC or device").navigationTitle("Therapeutic area")
                            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { showTherapies = false } } }
                    }
                }
            } else {
                ContentUnavailableView("Atlas catalogue unavailable", systemImage: "map", description: Text("The offline research assets could not be loaded."))
            }
        }.navigationTitle("Atlas")
    }

    private func sourceCoverage(_ iso2: String) -> String {
        guard let scope = NovaCountryCatalog.all.first(where: { $0.iso2 == iso2 }) else {
            return "Reference geography only; no reviewed national source scope."
        }
        return scope.coverage == .sourceCandidatesOnly
            ? "\(scope.candidateSourceCount) publisher candidates; rights not reviewed, data not admitted."
            : "Geography research only; no publisher candidate, data not admitted."
    }

    private func resetDecision() { hypothesis = ""; nextAction = ""; reviewed.removeAll() }

    private func map(country: AtlasCountry, layer: AtlasLayer) -> some View {
        Canvas { context, size in
            let scale = min(size.width / 360, size.height / 180) * zoom
            let centerLon = zoom == 1 ? 0 : country.lon
            let centerLat = zoom == 1 ? 0 : country.lat
            func project(_ lon: Double, _ lat: Double) -> CGPoint {
                CGPoint(x: size.width / 2 + (lon - centerLon) * scale, y: size.height / 2 - (lat - centerLat) * scale)
            }
            for shape in shapes {
                var path = Path()
                for polygon in shape.polygons {
                    for ring in polygon {
                        for (index, coordinate) in ring.enumerated() where coordinate.count == 2 {
                            let point = project(coordinate[0], coordinate[1])
                            if index == 0 { path.move(to: point) } else { path.addLine(to: point) }
                        }
                        path.closeSubpath()
                    }
                }
                let selected = shape.id == country.id
                context.fill(path, with: .color(overlay && selected && layer.kind == "choropleth" ? layer.mapColor : (night ? Color(red: 0.22, green: 0.29, blue: 0.36) : Color(red: 0.80, green: 0.84, blue: 0.80))), style: FillStyle(eoFill: true))
                context.stroke(path, with: .color(overlay && selected ? layer.mapColor : (night ? .gray : .white)), lineWidth: selected ? 1.5 : 0.5)
            }
            let point = project(country.lon, country.lat)
            let marker = scopeMarker(kind: layer.kind, at: point)
            if overlay { context.stroke(marker, with: .color(layer.mapColor), lineWidth: 2) }
        }.frame(height: 280).background(night ? Color(red: 0.08, green: 0.14, blue: 0.21) : Color(red: 0.91, green: 0.94, blue: 0.96)).clipShape(RoundedRectangle(cornerRadius: 12))
            .accessibilityLabel("Country reference map. Selected: " + country.name + ". Layer: " + layer.name + ". Not a measured value.")
    }

    private func scopeMarker(kind: String, at p: CGPoint) -> Path {
        let r: CGFloat = 9
        var marker = Path()
        func polygon(_ points: [(CGFloat, CGFloat)]) {
            guard let first = points.first else { return }
            marker.move(to: CGPoint(x: p.x + first.0 * r, y: p.y + first.1 * r))
            for (x, y) in points.dropFirst() {
                marker.addLine(to: CGPoint(x: p.x + x * r, y: p.y + y * r))
            }
            marker.closeSubpath()
        }
        func ring(_ radius: CGFloat) {
            marker.addEllipse(in: CGRect(x: p.x-radius, y: p.y-radius, width: radius*2, height: radius*2))
        }
        switch kind {
        case "diamond": polygon([(0,-1),(1,0),(0,1),(-1,0)])
        case "bar": marker.addRect(CGRect(x: p.x-r/2, y: p.y-r, width: r, height: r*2))
        case "square": marker.addRect(CGRect(x: p.x-r, y: p.y-r, width: r*2, height: r*2))
        case "network":
            ring(r)
            marker.move(to: CGPoint(x: p.x-r, y: p.y))
            marker.addLine(to: CGPoint(x: p.x+r, y: p.y))
            marker.move(to: CGPoint(x: p.x, y: p.y-r))
            marker.addLine(to: CGPoint(x: p.x, y: p.y+r))
        case "rings": ring(r); ring(r/2)
        case "risk": polygon([(0,-1),(1,1),(-1,1)])
        case "bubble": ring(r)
        default: ring(r/2)
        }
        return marker
    }
}
