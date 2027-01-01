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
            padResearchColumn()
        }
        scroll.addView(column)
        fun text(value: String, size: Float = 16f): TextView = TextView(context).apply {
            this.text = value
            researchType(size, heading = size >= 17f)
            setTextColor(context.getColor(if (size < 16f) R.color.nova_research_secondary else R.color.nova_research_primary))
            setPadding(0, dp(if (size >= 22f) 12 else 4), 0, dp(12))
            column.addView(this)
        }
        fun button(label: String, action: () -> Unit) = Button(context).apply {
            this.text = label
            researchAction()
            setOnClickListener { action() }
            column.addView(this)
        }
        button("Back to Intelligence", onBack)
        text("ATLAS / GLOBAL HEALTHCARE INTELLIGENCE", 13f)
        text("The world, in perspective.", 34f)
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
        val map = AtlasMapView(context, geo).apply {
            background = android.graphics.drawable.GradientDrawable().apply {
                cornerRadius = dp(22).toFloat()
                setColor(context.getColor(R.color.nova_research_group))
            }
            clipToOutline = true
        }
        column.addView(map, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (280 * context.resources.displayMetrics.density).toInt()))
        (map.layoutParams as LinearLayout.LayoutParams).bottomMargin = map.dp(16)
        button("Zoom in") { map.zoom = (map.zoom * 1.5).coerceAtMost(12.0); map.invalidate() }
        button("Zoom out") { map.zoom = (map.zoom / 1.5).coerceAtLeast(1.0); map.invalidate() }
        button("World view") { map.zoom = 1.0; map.invalidate() }
        button("Market detail") { map.zoom = 4.0; map.invalidate() }
        button("Toggle night geography") { map.night = !map.night; map.invalidate() }
        button("Toggle intelligence overlay") { map.overlay = !map.overlay; map.invalidate() }
        button("Explore in Google Maps") {
            val coordinates = selectedCountry.getDouble("lat").toString() + "," + selectedCountry.getDouble("lon")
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
                    .putExtra("atlas_lat", selectedCountry.getDouble("lat"))
                    .putExtra("atlas_lon", selectedCountry.getDouble("lon"))
                    .putExtra("atlas_name", selectedCountry.getString("name"))
                android.app.AlertDialog.Builder(context)
                    .setTitle("Load Google Maps imagery?")
                    .setMessage("This provider session may incur map charges and shares the selected public reference coordinate and ordinary connection information with Google. No device location, patient information or private research notes are sent.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Load imagery") { _, _ -> context.startActivity(target) }
                    .show()
            }
        }
        text("External Maps opens only the public country reference coordinate. No device location requested.", 13f)
        text("Natural Earth · equal-sized scope markers identify selection, not observed values or measured intensity.", 13f)
        val brief = text("", 18f)
        val evidence = text("")
        text("Analytical readiness", 20f).apply {
            if (android.os.Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
        }
        val analyticalRequirement = text("", 13f)
        text("Source & rights", 16f).apply { setTypeface(typeface, android.graphics.Typeface.BOLD) }
        text("Exact publisher, version and permitted purpose · Not verified", 13f)
        text("Comparable observations", 16f).apply { setTypeface(typeface, android.graphics.Typeface.BOLD) }
        text("Canonical identity, geography, period and unit · Not verified", 13f)
        text("Reproducible measure", 16f).apply { setTypeface(typeface, android.graphics.Typeface.BOLD) }
        text("Approved calculation, denominator and provenance · Not verified", 13f)
        text("Forecast validation", 16f).apply { setTypeface(typeface, android.graphics.Typeface.BOLD) }
        text("Accepted time series, backtest and uncertainty · Not verified", 13f)
        text("PANDORA / DECISION WORKSPACE", 13f)
        text("From insight to conviction.", 24f)
        text("01 / Frame", 17f)
        val hypothesis = EditText(context).apply { hint = "Working hypothesis"; contentDescription = hint }
        column.addView(hypothesis)
        text("02 / Investigate", 17f)
        val reviewStatus = text("", 16f).apply { accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }
        val reviewProgress = android.widget.ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal).apply {
            contentDescription = "Local research review progress"
        }
        column.addView(reviewProgress, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (16 * context.resources.displayMetrics.density).toInt()))
        val reviewRemaining = text("", 13f)
        val reviewControls = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        column.addView(reviewControls)
        text("03 / Decide · Evidence not admitted", 17f)
        val nextAction = EditText(context).apply { hint = "Next action"; contentDescription = hint }
        column.addView(nextAction)
        var previousScope = ""
        text("In-memory research notes only. No saved dossier or recommendation.", 13f)
        fun refresh() {
            val scope = JSONArray(listOf(selectedCountry.getString("id"), selectedTherapy, selectedLayer.getString("kind"))).toString()
            if (scope != previousScope) {
                previousScope = scope
                hypothesis.text.clear(); nextAction.text.clear()
                reviewControls.removeAllViews()
                val drivers = strings(selectedLayer.getJSONArray("drivers"))
                fun updateCoverage() {
                    val count = (0 until reviewControls.childCount).count { (reviewControls.getChildAt(it) as CheckBox).isChecked }
                    reviewStatus.text = "$count / ${drivers.size} self-reviewed topics · not verified evidence"
                    reviewProgress.max = drivers.size.coerceAtLeast(1)
                    reviewProgress.progress = count
                    reviewRemaining.text = "${drivers.size - count} not yet self-reviewed. All ${drivers.size} topics still require accepted evidence."
                }
                drivers.forEach { driver -> reviewControls.addView(CheckBox(context).apply { text = driver; setOnCheckedChangeListener { _, _ -> updateCoverage() } }) }
                updateCoverage()
            }
            map.country = selectedCountry
            map.selectionColor = Color.parseColor(selectedLayer.getString("color"))
            map.layerKind = selectedLayer.getString("kind")
            layerButtons.forEachIndexed { index, control ->
                val active = layers[index] == selectedLayer
                control.isSelected = active
                control.setCompoundDrawablesRelativeWithIntrinsicBounds(AtlasLayerIcon(layers[index].getString("kind"), control.currentTextColor, context.resources.displayMetrics.density), null, null, null)
            }
            map.contentDescription = "Country reference map: " + selectedCountry.getString("name")
            map.invalidate()
            brief.text = selectedCountry.getString("name") + " · " + selectedTherapy + "\n" +
                selectedLayer.getString("heading") + "\n" + selectedLayer.getString("question")
            analyticalRequirement.text = "Requirements for " + selectedLayer.getString("metric") + "; this offline view cannot certify any stage."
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
                selectedCountry = matches[it]; refresh()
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
        filterCountries("")
        filterTherapies("")
        val layerControls = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        // Insert controls directly after the existing layer label, before the map.
        column.addView(layerControls, column.indexOfChild(map))
        for (layer in layers) {
            val control = Button(context).apply {
                text = layer.getString("name")
                researchAction()
                gravity = android.view.Gravity.START or android.view.Gravity.CENTER_VERTICAL
                compoundDrawablePadding = (10 * resources.displayMetrics.density).toInt()
                setOnClickListener {
                    if (layer != selectedLayer) {
                        selectedLayer = layer
                        refresh()
                        revealSelection()
                    }
                }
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
