import React, { useMemo, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import catalog from "../../apps/portal/data/atlas-v3-catalog.json";
import directory from "../../docs/intelligence/country-101-client-catalog-20261118.json";
import { mobileDarkPalette, mobileLightPalette } from "./appearance";

const countrySources = new Map(directory.countries.map((country) => [country.iso2, country]));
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
  async function openMap() {
    if (!country) return;
    const coords = encodeURIComponent(country.lat + "," + country.lon);
    const url = Platform.OS === "ios" ? "https://maps.apple.com/?ll=" + coords : "https://www.google.com/maps/search/?api=1&query=" + coords;
    try { await Linking.openURL(url); setStatus("External map opened at a public country reference point."); }
    catch { setStatus("Could not open external map."); }
  }
  return <View style={styles.panel}>
    <Text style={styles.caption}>ATLAS / GLOBAL HEALTHCARE INTELLIGENCE</Text>
    <Text accessibilityRole="header" style={styles.heading}>Intelligence, in perspective.</Text>
    <Text style={styles.caption}>Research preview · no verified global market scores or live feeds.</Text>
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
    <View style={styles.row}>{catalog.layers.map((item, index) => <Pressable key={item.name} accessibilityRole="button" accessibilityState={{ selected: layerIndex === index }} style={[styles.choice, layerIndex === index && styles.selected]} onPress={() => setLayerIndex(index)}><Text style={layerIndex === index ? styles.selectedText : styles.text}>{item.name}</Text></Pressable>)}</View>
    <Text accessibilityRole="header" style={styles.heading}>{layer.heading}</Text>
    <Text style={styles.text}>{layer.question}</Text>
    <Text style={styles.caption}>{layer.metric} · not available. {sources ? sources.candidateSourceCount + " unapproved publisher candidate(s)." : "Source discovery required."}</Text>
    {layer.drivers.map((driver) => <Text key={driver} style={styles.text}>{driver} · evidence required</Text>)}
    <Pressable accessibilityRole="button" style={styles.choice} onPress={() => void openMap()}><Text style={styles.text}>Explore {country.name} in external Maps</Text></Pressable>
    <Text style={styles.caption}>Opening Maps shares only the selected public country reference coordinate with the map provider. No device location or account information.</Text>
    <Text accessibilityLiveRegion="polite" style={styles.caption}>{status}</Text>
  </View>;
}
