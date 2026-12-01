import React, { useMemo, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import catalog from "../../apps/portal/data/atlas-v3-catalog.json";
import directory from "../../docs/intelligence/country-101-client-catalog-20261118.json";
import { mobileDarkPalette, mobileLightPalette } from "./appearance";

const countrySources = new Map(directory.countries.map((country) => [country.iso2, country]));

// Original monochrome line artwork, rendered with React Native views.
// No Apple assets, icon fonts, network calls or extra native dependencies.
type AtlasSegment = readonly [number, number, number, number];
type AtlasRing = readonly [number, number, number];
type AtlasIconGeometry = { segments: readonly AtlasSegment[]; rings?: readonly AtlasRing[] };
const atlasLayerIcons: Record<string, AtlasIconGeometry> = {
  choropleth: { segments: [[3,5,3,19],[3,19,21,19],[6,15,11,10],[11,10,15,13],[15,13,21,5],[16,5,21,5],[21,5,21,10]] },
  bubble: { segments: [[5,14,14,5],[10,19,19,10],[14,5,17,5],[17,5,19,7],[19,7,19,10],[5,14,5,17],[5,17,7,19],[7,19,10,19],[9,10,14,15]] },
  diamond: { segments: [[4,3,4,9],[4,9,6,12],[6,12,9,13],[9,13,12,12],[12,12,14,9],[14,9,14,3],[9,13,9,17],[9,17,12,20],[12,20,17,20],[17,20,19,17],[19,17,19,12]], rings: [[19,9,3]] },
  bar: { segments: [[3,6,21,6],[21,6,21,18],[21,18,3,18],[3,18,3,6],[3,10,21,10],[6,15,10,15]] },
  network: { segments: [[3,7,12,3],[12,3,21,7],[21,7,21,17],[21,17,12,21],[12,21,3,17],[3,17,3,7],[3,7,12,11],[12,11,21,7],[12,11,12,21]] },
  square: { segments: [[12,3,20,6],[20,6,19,15],[19,15,16,19],[16,19,12,22],[12,22,8,19],[8,19,5,15],[5,15,4,6],[4,6,12,3],[8,12,11,15],[11,15,16,9]] },
  rings: { segments: [[9,3,15,3],[10,3,10,10],[10,10,4,19],[4,19,5,21],[5,21,19,21],[19,21,20,19],[20,19,14,10],[14,10,14,3],[7,15,17,15]] },
  risk: { segments: [[12,3,22,20],[22,20,2,20],[2,20,12,3],[12,9,12,14]], rings: [[12,17,0.8]] },
};

function AtlasLayerIcon({ kind, color }: { kind: string; color: string }) {
  const geometry = atlasLayerIcons[kind] ?? { segments: [], rings: [[12,12,8]] as const };
  const weight = 1.6;
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 24, height: 24 }}>
    {geometry.segments.map(([x1,y1,x2,y2]) => {
      const length = Math.hypot(x2-x1,y2-y1);
      const angle = Math.atan2(y2-y1,x2-x1) * 180 / Math.PI;
      return <View key={JSON.stringify([x1,y1,x2,y2])} style={{ position: "absolute", width: length, height: weight, borderRadius: weight/2, backgroundColor: color, left: (x1+x2-length)/2, top: (y1+y2-weight)/2, transform: [{ rotate: angle + "deg" }] }} />;
    })}
    {geometry.rings?.map(([x,y,r]) => <View key={JSON.stringify([x,y,r])} style={{ position: "absolute", left: x-r, top: y-r, width: 2*r, height: 2*r, borderRadius: r, borderWidth: Math.min(weight,r), borderColor: color }} />)}
  </View>;
}
export function AtlasScopeScreen({ darkMode = false }: { darkMode?: boolean }) {
  const palette = darkMode ? mobileDarkPalette : mobileLightPalette;
  const [query, setQuery] = useState("");
  const [id, setId] = useState("GBR");
  const [therapyQuery, setTherapyQuery] = useState("");
  const [therapy, setTherapy] = useState(catalog.therapies[0]);
  const [layerIndex, setLayerIndex] = useState(0);
  const [showCountries, setShowCountries] = useState(false);
  const [showTherapies, setShowTherapies] = useState(false);
  const [countryLimit, setCountryLimit] = useState(12);
  const [therapyLimit, setTherapyLimit] = useState(12);
  const [status, setStatus] = useState("");
  const [decisions, setDecisions] = useState<Record<string, { hypothesis: string; action: string; reviewed: string[] }>>({});
  const scope = JSON.stringify([id, therapy, layerIndex]);
  const decision = decisions[scope] ?? { hypothesis: "", action: "", reviewed: [] };
  function updateDecision(patch: Partial<typeof decision>) { setDecisions((current) => ({ ...current, [scope]: { ...(current[scope] ?? { hypothesis: "", action: "", reviewed: [] }), ...patch } })); }
  const country = catalog.countries.find((item) => item.id === id);
  const layer = catalog.layers[layerIndex];
  const sources = country ? countrySources.get(country.iso2) : undefined;
  const countries = useMemo(() => catalog.countries.filter((item) =>
    [item.name, item.iso2, item.id, item.aliases].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [query]);
  const therapies = useMemo(() => catalog.therapies.filter((item) => item.toLocaleLowerCase().includes(therapyQuery.trim().toLocaleLowerCase())), [therapyQuery]);
  const styles = StyleSheet.create({
    panel: { padding: 16, borderWidth: 1, borderColor: palette.border, borderRadius: 14, gap: 12, marginVertical: 10 },
    heading: { color: palette.primary, fontSize: 27, fontWeight: "700" },
    text: { color: palette.primary, fontSize: 16, lineHeight: 23 },
    caption: { color: palette.secondary, fontSize: 13, lineHeight: 19 },
    input: { color: palette.primary, borderColor: palette.border, borderWidth: 1, borderRadius: 9, minHeight: 48, padding: 12 },
    row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    choice: { borderColor: palette.border, borderWidth: 1, borderRadius: 10, padding: 12, minHeight: 48, justifyContent: "center" },
    selected: { backgroundColor: palette.primary },
    selectedText: { color: palette.canvas, fontSize: 15, fontWeight: "600" },
  });
  if (!country || !layer) return null;
  async function openMap(google = false) {
    if (!country) return;
    const coords = encodeURIComponent(country.lat + "," + country.lon);
    const url = !google && Platform.OS === "ios" ? "https://maps.apple.com/?ll=" + coords : "https://www.google.com/maps/search/?api=1&query=" + coords;
    try { await Linking.openURL(url); setStatus("External map opened at a public country reference point."); }
    catch { setStatus("Could not open external map."); }
  }
  return <View style={styles.panel}>
    <Text style={styles.caption}>ATLAS / GLOBAL HEALTHCARE INTELLIGENCE</Text>
    <Text accessibilityRole="header" style={styles.heading}>The world, in perspective.</Text>
    <Text style={styles.caption}>MAPS EDITION · Evidence-only research · no verified global market scores or live feeds.</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: showCountries }} style={styles.choice} onPress={() => setShowCountries(!showCountries)}>
      <Text style={styles.text}>{country.name} · {catalog.countries.length} markets</Text>
    </Pressable>
    {showCountries && <View style={{ gap: 6 }}>
      <TextInput accessibilityLabel="Search country, code or alias" style={styles.input} value={query} onChangeText={(value) => { setQuery(value); setCountryLimit(12); }} placeholder="Search every market" placeholderTextColor={palette.tertiary} />
      {countries.slice(0, countryLimit).map((item) => <Pressable key={item.id} accessibilityRole="button" style={styles.choice} onPress={() => { setId(item.id); setShowCountries(false); setStatus(""); }}><Text style={styles.text}>{item.name} · {item.iso2}</Text></Pressable>)}
      {countries.length > countryLimit && <Pressable accessibilityRole="button" style={styles.choice} onPress={() => setCountryLimit((value) => value + 24)}><Text style={styles.text}>Show more countries</Text></Pressable>}
      {!countries.length && <Text style={styles.caption}>No matching country.</Text>}
    </View>}
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: showTherapies }} style={styles.choice} onPress={() => setShowTherapies(!showTherapies)}><Text style={styles.text}>{therapy} · {catalog.therapies.length} filters</Text></Pressable>
    {showTherapies && <View style={{ gap: 6 }}>
      <TextInput accessibilityLabel="Search therapeutic areas" style={styles.input} value={therapyQuery} onChangeText={(value) => { setTherapyQuery(value); setTherapyLimit(12); }} placeholder="Therapy, ATC or device" placeholderTextColor={palette.tertiary} />
      {therapies.slice(0, therapyLimit).map((item) => <Pressable key={item} accessibilityRole="button" style={styles.choice} onPress={() => { setTherapy(item); setShowTherapies(false); }}><Text style={styles.text}>{item}</Text></Pressable>)}
      {therapies.length > therapyLimit && <Pressable accessibilityRole="button" style={styles.choice} onPress={() => setTherapyLimit((value) => value + 24)}><Text style={styles.text}>Show more therapies</Text></Pressable>}
    </View>}
    <Text style={styles.caption}>INTELLIGENCE LAYERS</Text>
    <View style={{ gap: 8 }}>{catalog.layers.map((item, index) => {
      const active = layerIndex === index;
      return <Pressable key={item.name} accessibilityLabel={item.name} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.choice, { flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: 12 }, active && styles.selected]} onPress={() => setLayerIndex(index)}>
        <AtlasLayerIcon kind={item.kind} color={active ? palette.canvas : palette.primary} />
        <Text style={[active ? styles.selectedText : styles.text, { flex: 1 }]}>{item.name}</Text>
      </Pressable>;
    })}</View>
    <Text accessibilityRole="header" style={styles.heading}>{layer.heading}</Text>
    <Text style={styles.text}>{layer.question}</Text>
    <Text style={styles.caption}>{layer.metric} · not available. {sources ? sources.candidateSourceCount + " unapproved publisher candidate(s)." : "Source discovery required."}</Text>
    {layer.drivers.map((driver) => <Text key={driver} style={styles.text}>{driver} · evidence required</Text>)}
    <Pressable accessibilityRole="button" style={styles.choice} onPress={() => void openMap()}><Text style={styles.text}>Explore {country.name} in external Maps</Text></Pressable>
    <Text style={styles.caption}>Opening Maps shares only the selected public country reference coordinate with the map provider. No device location or account information.</Text>
    <Pressable accessibilityRole="button" style={styles.choice} onPress={() => void openMap(true)}><Text style={styles.text}>Explore in Google Maps</Text></Pressable>
    <Text accessibilityLiveRegion="polite" style={styles.caption}>{status}</Text>
    <Text style={styles.caption}>PROJECT PANDORA / DECISION WORKSPACE</Text>
    <Text accessibilityRole="header" style={styles.heading}>From insight to conviction.</Text>
    <Text style={styles.text}>01 / Frame</Text>
    <TextInput accessibilityLabel="Working hypothesis" style={styles.input} multiline value={decision.hypothesis} onChangeText={(hypothesis) => updateDecision({ hypothesis })} maxLength={2000} placeholder="Working hypothesis" placeholderTextColor={palette.tertiary} />
    <Text style={styles.text}>02 / Investigate</Text>
    {layer.drivers.map((driver) => <Pressable key={driver} accessibilityRole="checkbox" accessibilityState={{ checked: decision.reviewed.includes(driver) }} style={styles.choice} onPress={() => updateDecision({ reviewed: decision.reviewed.includes(driver) ? decision.reviewed.filter((item) => item !== driver) : [...decision.reviewed, driver] })}><Text style={styles.text}>{decision.reviewed.includes(driver) ? "Reviewed · " : "Review · "}{driver}</Text></Pressable>)}
    <Text style={styles.caption}>{decision.reviewed.length} / {layer.drivers.length} self-reviewed topics · not verified evidence</Text>
    <Text style={styles.text}>03 / Decide · Evidence not admitted</Text>
    <TextInput accessibilityLabel="Next action" style={styles.input} multiline value={decision.action} onChangeText={(action) => updateDecision({ action })} maxLength={2000} placeholder="Next action" placeholderTextColor={palette.tertiary} />
    <Text style={styles.caption}>Research notes are scoped to the selected country, therapy and layer; held in memory only.</Text>
  </View>;
}
