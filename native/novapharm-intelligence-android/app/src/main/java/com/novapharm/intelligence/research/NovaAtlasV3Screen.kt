package com.novapharm.intelligence.research

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.CheckBox
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.drawable.Drawable
import android.graphics.Paint
import android.graphics.Path
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.AdapterView
import android.text.Editable
import android.text.TextWatcher
import org.json.JSONArray
import org.json.JSONObject

/** Offline Atlas research scope; no network, device location or live medicine data. */
object NovaAtlasV3Screen {
    private const val BLUE = 0xff2546d8.toInt()
    private fun read(context: Context, name: String): String =
        context.assets.open(name).bufferedReader().use { it.readText() }
    private fun objects(array: JSONArray): List<JSONObject> =
        (0 until array.length()).map { array.getJSONObject(it) }
    private fun strings(array: JSONArray): List<String> =
        (0 until array.length()).map { array.getString(it) }

    fun create(context: Context, onBack: () -> Unit): View {
        val scroll = ScrollView(context).apply {
            setBackgroundColor(context.getColor(R.color.nova_research_canvas))
            isFillViewport = true
            setOnApplyWindowInsetsListener { view, insets ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val bars = insets.getInsets(WindowInsets.Type.systemBars())
                    view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
                } else {
                    @Suppress("DEPRECATION")
                    view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
                }
                insets
            }
        }
        val column = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (20 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, pad)
        }
        scroll.addView(column)
        fun text(value: String, size: Float = 16f): TextView = TextView(context).apply {
            this.text = value
            textSize = size
            setTextColor(context.getColor(R.color.nova_research_primary))
            setPadding(0, 8, 0, 8)
            column.addView(this)
        }
        fun button(label: String, action: () -> Unit) = Button(context).apply {
            this.text = label
            setOnClickListener { action() }
            column.addView(this)
        }
        button("Back to Intelligence", onBack)
        text("ATLAS / GLOBAL HEALTHCARE INTELLIGENCE", 13f)
        text("The world, in perspective.", 28f)
        text("MAPS EDITION · Evidence-only research · no verified global market metrics or live pharmaceutical feeds.")
        val catalog = try { JSONObject(read(context, "atlas-v3-catalog.json")) } catch (_: Exception) {
            text("Atlas catalogue unavailable."); return scroll
        }
        val geo = try { JSONArray(read(context, "atlas-v3-geography.json")) } catch (_: Exception) {
            text("Atlas geography unavailable."); return scroll
        }
        val countries = objects(catalog.getJSONArray("countries"))
        val therapies = strings(catalog.getJSONArray("therapies"))
        val layers = objects(catalog.getJSONArray("layers"))
        if (countries.isEmpty() || therapies.isEmpty() || layers.isEmpty()) return scroll
        var selectedCountry = countries.firstOrNull { it.getString("id") == "GBR" } ?: countries.first()
        var selectedTherapy = therapies.first()
        var selectedLayer = layers.first()
        val countrySearch = EditText(context).apply { hint = "Search country or code"; contentDescription = hint }
        text("Country or territory · " + countries.size, 14f)
        column.addView(countrySearch)
        val countrySpinner = Spinner(context).apply { contentDescription = "Select market" }
        column.addView(countrySpinner)
        val therapySearch = EditText(context).apply { hint = "Search therapy, ATC or device"; contentDescription = hint }
        text("Therapeutic area · " + therapies.size, 14f)
        column.addView(therapySearch)
        val therapySpinner = Spinner(context).apply { contentDescription = "Select therapeutic area" }
        column.addView(therapySpinner)
        text("Intelligence layer", 14f)
        val layerButtons = mutableListOf<Button>()
        val localDirectory = try {
            JSONObject(read(context, "atlas-geographic-directory.json"))
        } catch (_: Exception) { null }
        val localCities = try { localDirectory?.let { objects(it.getJSONArray("cities")) } ?: emptyList() } catch (_: Exception) { emptyList() }
        val localFacilities = try { localDirectory?.let { objects(it.getJSONArray("facilities")) } ?: emptyList() } catch (_: Exception) { emptyList() }
        var localLevel = "global"
        var regionID = ""
        var cityID = ""
        var institutionType = "All"
        var facilityID = ""
        fun marketCities() = localCities.filter { it.optString("country") == selectedCountry.getString("id") }
        fun scopedCities() = marketCities().filter { regionID.isEmpty() || it.optString("region") == regionID }
        fun selectedCity() = if (localLevel == "global") null else scopedCities().firstOrNull { it.optString("id") == cityID }
        fun institutions() = selectedCity()?.let { city ->
            localFacilities.filter { it.optString("city") == city.optString("id") && (institutionType == "All" || it.optString("type") == institutionType) }
        } ?: emptyList()
        fun selectedInstitution() = if (localLevel == "facility") institutions().firstOrNull { it.optString("id") == facilityID } else null
        fun focus(): JSONObject = selectedInstitution() ?: selectedCity() ?: selectedCountry
        var onLocalChanged: () -> Unit = {}
        val localControls = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        column.addView(localControls)
        fun drawLocal() {
            localControls.removeAllViews()
            fun label(value: String) { localControls.addView(TextView(context).apply { text = value; textSize = 14f }) }
            fun choose(label: String, values: List<Pair<String, String>>, action: (String) -> Unit) {
                localControls.addView(Button(context).apply {
                    text = label
                    setOnClickListener {
                        android.app.AlertDialog.Builder(context).setTitle(label)
                            .setItems(values.map { it.second }.toTypedArray()) { _, which ->
                                action(values[which].first); drawLocal(); onLocalChanged()
                            }.setNegativeButton("Cancel", null).show()
                    }
                })
            }
            choose("Geographic scale: " + localLevel, listOf("global" to "Global", "national" to "Regional", "facility" to "Institution")) { localLevel = it }
            if (localLevel != "global") {
                val regions = marketCities().map { it.optString("region") }.distinct().sorted()
                choose("Region: " + (regionID.ifEmpty { "All represented regions" }), listOf("" to "All represented regions") + regions.map { it to it }) {
                    regionID = it; cityID = ""; facilityID = ""
                }
                choose("City: " + (selectedCity()?.optString("name") ?: "Select a city"), listOf("" to "No selection") + scopedCities().map { it.optString("id") to it.optString("name") }) {
                    cityID = it; facilityID = ""
                }
                label("${scopedCities().size} reference cities · directory only; coverage unknown.")
            }
            if (localLevel == "facility") {
                choose("Institution type: " + institutionType, listOf("All", "Hospital", "Research", "Pharmacy", "Manufacturer", "Logistics").map { it to it }) {
                    institutionType = it; facilityID = ""
                }
                if (selectedCity() != null) {
                    choose("Institution: " + (selectedInstitution()?.optString("name") ?: "Select an institution"), listOf("" to "No selection") + institutions().map { it.optString("id") to it.optString("name") }) { facilityID = it }
                }
                val institution = selectedInstitution()
                if (institution != null) {
                    label(institution.optString("name") + " · " + institution.optString("type"))
                    label(institution.optString("address") + "\n" + institution.optString("owner"))
                    label("Official source: " + institution.optString("source"))
                    label("Source-linked identity only; institution analytics not admitted.")
                } else label("Select a city and an institution; missing records do not establish absence.")
            }
            label("Selected reference: " + focus().optString("name"))
        }
        val map = AtlasMapView(context, geo)
        column.addView(map, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (280 * context.resources.displayMetrics.density).toInt()))
        button("Zoom in") { map.zoom = (map.zoom * 1.5).coerceAtMost(12.0); map.invalidate() }
        button("Zoom out") { map.zoom = (map.zoom / 1.5).coerceAtLeast(1.0); map.invalidate() }
        button("World view") { map.zoom = 1.0; map.invalidate() }
        button("Market detail") { map.zoom = 4.0; map.invalidate() }
        button("Toggle night geography") { map.night = !map.night; map.invalidate() }
        button("Toggle intelligence overlay") { map.overlay = !map.overlay; map.invalidate() }
        button("Explore in Google Maps") {
            val reference = focus()
            val coordinates = reference.getDouble("lat").toString() + "," + reference.getDouble("lon")
            val uri = Uri.parse("https://www.google.com/maps/search/").buildUpon().appendQueryParameter("api", "1").appendQueryParameter("query", coordinates).build()
            try { context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            catch (_: android.content.ActivityNotFoundException) { android.widget.Toast.makeText(context, "No external Maps application available.", android.widget.Toast.LENGTH_SHORT).show() }
        }
        val embeddedMaps = android.content.ComponentName(context.packageName, "com.novapharm.intelligence.research.AtlasGoogleMapsActivity")
        val embeddedAvailable = try { context.packageManager.getActivityInfo(embeddedMaps, 0); true }
            catch (_: android.content.pm.PackageManager.NameNotFoundException) { false }
        if (embeddedAvailable) {
            button("Open embedded Google Maps") {
                val target = Intent().setComponent(embeddedMaps).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    .putExtra("atlas_lat", focus().getDouble("lat"))
                    .putExtra("atlas_lon", focus().getDouble("lon"))
                    .putExtra("atlas_name", focus().getString("name"))
                context.startActivity(target)
            }
        }
        text("External Maps opens only the selected public reference coordinate. Offline map retains country boundaries. No device location requested.", 13f)
        text("Natural Earth · equal-sized scope markers identify selection, not observed values or measured intensity.", 13f)
        val countryCoverage = try {
            val data = JSONObject(read(context, "atlas-source-coverage.json"))
            require(!data.getBoolean("productionAccepted"))
            objects(data.getJSONArray("countries")).associateBy { it.getString("iso2") }
        } catch (_: Exception) { null }
        val sourceCoverage = text("", 14f).apply { accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }
        val globalCoverage = NovaGlobalDataCoveragePanel(context)
        column.addView(globalCoverage.view)
        val brief = text("", 18f)
        val evidence = text("")
        text("PANDORA / DECISION WORKSPACE", 13f)
        text("From insight to conviction.", 23f)
        text("01 / Frame", 17f)
        val hypothesis = EditText(context).apply { hint = "Working hypothesis"; contentDescription = hint }
        column.addView(hypothesis)
        text("02 / Investigate", 17f)
        val reviewStatus = text("", 13f)
        val reviewControls = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        column.addView(reviewControls)
        text("03 / Decide · Evidence not admitted", 17f)
        val nextAction = EditText(context).apply { hint = "Next action"; contentDescription = hint }
        column.addView(nextAction)
        var previousScope = ""
        text("In-memory research notes only. No saved dossier or recommendation.", 13f)
        fun refresh() {
            val scope = JSONArray(listOf(selectedCountry.getString("id"), selectedTherapy, selectedLayer.getString("kind"), localLevel, regionID, selectedCity()?.optString("id"), selectedInstitution()?.optString("id"), institutionType)).toString()
            if (scope != previousScope) {
                previousScope = scope
                hypothesis.text.clear(); nextAction.text.clear()
                reviewControls.removeAllViews()
                val drivers = strings(selectedLayer.getJSONArray("drivers"))
                fun updateCoverage() {
                    val count = (0 until reviewControls.childCount).count { (reviewControls.getChildAt(it) as CheckBox).isChecked }
                    reviewStatus.text = "$count / ${drivers.size} self-reviewed topics · not verified evidence"
                }
                drivers.forEach { driver -> reviewControls.addView(CheckBox(context).apply { text = driver; setOnCheckedChangeListener { _, _ -> updateCoverage() } }) }
                updateCoverage()
            }
            val scopeCoverage = countryCoverage?.get(selectedCountry.getString("iso2"))
            sourceCoverage.text = "Legacy 101-market source coverage · " + when {
                countryCoverage == null -> "Coverage metadata unavailable; data not admitted."
                scopeCoverage == null -> "Reference geography only; no reviewed national source scope."
                scopeCoverage.getString("coverage") == "source-candidates-only" -> "${scopeCoverage.getInt("candidateSourceCount")} publisher candidates; rights not reviewed, data not admitted."
                else -> "Geography research only; no publisher candidate, data not admitted."
            }
            globalCoverage.selectMarket(selectedCountry.getString("iso2"))
            map.country = selectedCountry
            map.selectionColor = Color.parseColor(selectedLayer.getString("color"))
            map.layerKind = selectedLayer.getString("kind")
            layerButtons.forEachIndexed { index, control ->
                val active = layers[index] == selectedLayer
                control.isSelected = active
                control.alpha = 1f
                control.setTextColor(if (active) Color.WHITE else context.getColor(R.color.nova_research_primary))
                control.backgroundTintList = android.content.res.ColorStateList.valueOf(if (active) 0xff0b0b0e.toInt() else context.getColor(R.color.nova_research_canvas))
                control.setCompoundDrawablesRelativeWithIntrinsicBounds(AtlasLayerIcon(layers[index].getString("kind"), control.currentTextColor, context.resources.displayMetrics.density), null, null, null)
            }
            map.contentDescription = "Country reference map: " + selectedCountry.getString("name")
            map.invalidate()
            brief.text = selectedCountry.getString("name") + " · " + selectedTherapy + "\n" +
                selectedLayer.getString("heading") + "\n" + selectedLayer.getString("question")
            evidence.text = selectedLayer.getString("metric") + ": Not available. Accepted comparable observations required.\n\n" +
                strings(selectedLayer.getJSONArray("drivers")).joinToString("\n") { it + " · evidence required" }
        }
        fun bind(spinner: Spinner, values: List<String>, selected: Int, onSelect: (Int) -> Unit) {
            spinner.onItemSelectedListener = null
            spinner.adapter = ArrayAdapter(context, android.R.layout.simple_spinner_dropdown_item, values)
            if (values.isNotEmpty()) spinner.setSelection(selected.coerceIn(values.indices))
            spinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                    if (position in values.indices) onSelect(position)
                }
                override fun onNothingSelected(parent: AdapterView<*>?) {}
            }
        }
        fun filterCountries(query: String) {
            val matches = countries.filter { c -> listOf("name", "id", "iso2", "aliases").any { c.getString(it).contains(query, ignoreCase = true) } }
            bind(countrySpinner, matches.map { it.getString("name") + " · " + it.getString("iso2") }, matches.indexOf(selectedCountry)) {
                val next = matches[it]
                if (next.getString("id") != selectedCountry.getString("id")) { regionID = ""; cityID = ""; facilityID = ""; institutionType = "All" }
                selectedCountry = next; drawLocal(); refresh()
            }
        }
        fun filterTherapies(query: String) {
            val matches = therapies.filter { it.contains(query, ignoreCase = true) }
            bind(therapySpinner, matches, matches.indexOf(selectedTherapy)) {
                selectedTherapy = matches[it]; refresh()
            }
        }
        fun watch(edit: EditText, update: (String) -> Unit) {
            edit.addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) { update(s?.toString().orEmpty()) }
                override fun afterTextChanged(s: Editable?) {}
            })
        }
        onLocalChanged = { refresh() }
        drawLocal()
        filterCountries("")
        filterTherapies("")
        val layerControls = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        // Insert controls directly after the existing layer label, before the map.
        column.addView(layerControls, column.indexOfChild(map))
        for (layer in layers) {
            val control = Button(context).apply {
                text = layer.getString("name")
                isAllCaps = false
                gravity = android.view.Gravity.START or android.view.Gravity.CENTER_VERTICAL
                minHeight = (48 * resources.displayMetrics.density).toInt()
                compoundDrawablePadding = (10 * resources.displayMetrics.density).toInt()
                setOnClickListener { selectedLayer = layer; refresh() }
            }
            layerButtons.add(control)
            layerControls.addView(control)
        }
        watch(countrySearch, ::filterCountries)
        watch(therapySearch, ::filterTherapies)
        refresh()
        return scroll
    }

    /** Original native line artwork. No Apple glyphs, fonts or copied symbol paths. */
    private class AtlasLayerIcon(private val kind: String, color: Int, density: Float) : Drawable() {
        private val size = (22 * density).toInt().coerceAtLeast(1)
        private val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = color; style = Paint.Style.STROKE; strokeWidth = 1.7f
            strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
        }
        override fun getIntrinsicWidth() = size
        override fun getIntrinsicHeight() = size
        override fun setAlpha(alpha: Int) { pen.alpha = alpha; invalidateSelf() }
        override fun setColorFilter(colorFilter: ColorFilter?) { pen.colorFilter = colorFilter; invalidateSelf() }
        @Suppress("DEPRECATION")
        override fun getOpacity() = PixelFormat.TRANSLUCENT
        override fun draw(canvas: Canvas) {
            canvas.save()
            canvas.translate(bounds.left.toFloat(), bounds.top.toFloat())
            canvas.scale(bounds.width() / 24f, bounds.height() / 24f)
            fun line(vararg coords: Float) {
                val path = Path()
                path.moveTo(coords[0], coords[1])
                for (index in 2 until coords.size step 2) path.lineTo(coords[index], coords[index + 1])
                canvas.drawPath(path, pen)
            }
            fun rect(l: Float, t: Float, r: Float, b: Float, radius: Float = 2f) {
                canvas.drawRoundRect(RectF(l, t, r, b), radius, radius, pen)
            }
            when (kind) {
                "choropleth" -> { line(3f, 19f, 3f, 5f); line(3f, 19f, 21f, 19f); line(6f, 15f, 11f, 10f, 15f, 13f, 21f, 5f); line(16f, 5f, 21f, 5f, 21f, 10f) }
                "bubble" -> {
                    canvas.save(); canvas.rotate(-42f, 12f, 12f)
                    rect(7f, 3f, 17f, 21f, 5f); line(7f, 12f, 17f, 12f); canvas.restore()
                }
                "diamond" -> {
                    line(4f, 3f, 4f, 9f, 6f, 12f, 9f, 13f, 12f, 12f, 14f, 9f, 14f, 3f)
                    line(9f, 13f, 9f, 17f, 12f, 20f, 17f, 20f, 19f, 17f, 19f, 12f)
                    canvas.drawCircle(19f, 9f, 3f, pen)
                }
                "bar" -> { rect(3f, 6f, 21f, 18f); line(3f, 10f, 21f, 10f); line(6f, 15f, 10f, 15f) }
                "network" -> { line(3f, 7f, 12f, 3f, 21f, 7f, 21f, 17f, 12f, 21f, 3f, 17f, 3f, 7f, 12f, 11f, 21f, 7f); line(12f, 11f, 12f, 21f) }
                "square" -> { line(12f, 3f, 20f, 6f, 19f, 15f, 16f, 19f, 12f, 22f, 8f, 19f, 5f, 15f, 4f, 6f, 12f, 3f); line(8f, 12f, 11f, 15f, 16f, 9f) }
                "rings" -> { line(9f, 3f, 15f, 3f); line(10f, 3f, 10f, 10f, 4f, 19f, 5f, 21f, 19f, 21f, 20f, 19f, 14f, 10f, 14f, 3f); line(7f, 15f, 17f, 15f) }
                "risk" -> { line(12f, 3f, 22f, 20f, 2f, 20f, 12f, 3f); line(12f, 9f, 12f, 14f); canvas.drawPoint(12f, 17f, pen) }
                else -> canvas.drawCircle(12f, 12f, 8f, pen)
            }
            canvas.restore()
        }
    }

    private class AtlasMapView(context: Context, private val geography: JSONArray) : View(context) {
        var country: JSONObject? = null
        var zoom = 1.0
        var night = false
        var overlay = true
        var selectionColor = BLUE
        var layerKind = "choropleth"
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            canvas.drawColor(if (night) 0xff142436.toInt() else 0xffe9f0f4.toInt())
            val selected = country ?: return
            val scale = minOf(width / 360.0, height / 180.0) * zoom
            val centerLon = if (zoom == 1.0) 0.0 else selected.getDouble("lon")
            val centerLat = if (zoom == 1.0) 0.0 else selected.getDouble("lat")
            fun x(lon: Double) = (width / 2.0 + (lon - centerLon) * scale).toFloat()
            fun y(lat: Double) = (height / 2.0 - (lat - centerLat) * scale).toFloat()
            for (i in 0 until geography.length()) {
                val shape = geography.getJSONArray(i)
                val path = Path().apply { fillType = Path.FillType.EVEN_ODD }
                val polygons = shape.getJSONArray(2)
                for (p in 0 until polygons.length()) {
                    val polygon = polygons.getJSONArray(p)
                    for (r in 0 until polygon.length()) {
                        val ring = polygon.getJSONArray(r)
                        for (j in 0 until ring.length()) {
                            val point = ring.getJSONArray(j)
                            if (j == 0) path.moveTo(x(point.getDouble(0)), y(point.getDouble(1)))
                            else path.lineTo(x(point.getDouble(0)), y(point.getDouble(1)))
                        }
                        path.close()
                    }
                }
                paint.style = Paint.Style.FILL
                paint.color = if (overlay && shape.getString(0) == selected.getString("id") && layerKind == "choropleth") selectionColor else if (night) 0xff354759.toInt() else 0xffd9dfd8.toInt()
                canvas.drawPath(path, paint)
                paint.style = Paint.Style.STROKE
                paint.color = if (overlay && shape.getString(0) == selected.getString("id")) selectionColor else if (night) 0xff637586.toInt() else Color.WHITE
                paint.strokeWidth = if (shape.getString(0) == selected.getString("id")) 1.5f else 0.6f
                canvas.drawPath(path, paint)
            }
            if (!overlay) return
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = 2f
            paint.color = selectionColor
            val px = x(selected.getDouble("lon")); val py = y(selected.getDouble("lat"))
            val r = 9f * resources.displayMetrics.density
            fun polygon(vararg coords: Float) {
                val marker = Path().apply {
                    moveTo(px + coords[0] * r, py + coords[1] * r)
                    for (i in 2 until coords.size step 2) lineTo(px + coords[i] * r, py + coords[i + 1] * r)
                    close()
                }
                canvas.drawPath(marker, paint)
            }
            when (layerKind) {
                "diamond" -> polygon(0f, -1f, 1f, 0f, 0f, 1f, -1f, 0f)
                "bar" -> canvas.drawRect(px-r/2, py-r, px+r/2, py+r, paint)
                "square" -> canvas.drawRect(px-r, py-r, px+r, py+r, paint)
                "network" -> {
                    canvas.drawCircle(px, py, r, paint)
                    canvas.drawLine(px-r, py, px+r, py, paint)
                    canvas.drawLine(px, py-r, px, py+r, paint)
                }
                "rings" -> { canvas.drawCircle(px, py, r, paint); canvas.drawCircle(px, py, r/2, paint) }
                "risk" -> polygon(0f, -1f, 1f, 1f, -1f, 1f)
                "bubble" -> canvas.drawCircle(px, py, r, paint)
                else -> canvas.drawCircle(px, py, r/2, paint)
            }
        }
    }
}
