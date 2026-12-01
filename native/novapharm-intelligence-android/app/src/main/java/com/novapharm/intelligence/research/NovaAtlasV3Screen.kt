package com.novapharm.intelligence.research

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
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
        text("Intelligence, in perspective.", 28f)
        text("Offline research preview · no verified global market metrics or live pharmaceutical feeds.")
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
        val layerSpinner = Spinner(context).apply { contentDescription = "Select intelligence layer" }
        column.addView(layerSpinner)
        val map = AtlasMapView(context, geo)
        column.addView(map, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (280 * context.resources.displayMetrics.density).toInt()))
        button("Zoom in") { map.zoom = (map.zoom * 1.5).coerceAtMost(12.0); map.invalidate() }
        button("Zoom out") { map.zoom = (map.zoom / 1.5).coerceAtLeast(1.0); map.invalidate() }
        button("World view") { map.zoom = 1.0; map.invalidate() }
        text("Natural Earth · simplified boundaries. Colour marks selection, not measured intensity.", 13f)
        val brief = text("", 18f)
        val evidence = text("")
        text("PANDORA / DECISION WORKSPACE", 13f)
        text("From insight to conviction.", 23f)
        column.addView(EditText(context).apply { hint = "Working hypothesis"; contentDescription = hint })
        column.addView(EditText(context).apply { hint = "Next action"; contentDescription = hint })
        text("In-memory research notes only. No saved dossier or recommendation.", 13f)
        fun refresh() {
            map.country = selectedCountry
            map.selectionColor = Color.parseColor(selectedLayer.getString("color"))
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
        bind(layerSpinner, layers.map { it.getString("name") }, 0) { selectedLayer = layers[it]; refresh() }
        watch(countrySearch, ::filterCountries)
        watch(therapySearch, ::filterTherapies)
        refresh()
        return scroll
    }

    private class AtlasMapView(context: Context, private val geography: JSONArray) : View(context) {
        var country: JSONObject? = null
        var zoom = 1.0
        var selectionColor = BLUE
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            canvas.drawColor(0xffe9f0f4.toInt())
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
                paint.color = if (shape.getString(0) == selected.getString("id")) selectionColor else 0xffd9dfd8.toInt()
                canvas.drawPath(path, paint)
                paint.style = Paint.Style.STROKE
                paint.color = Color.WHITE
                paint.strokeWidth = 0.6f
                canvas.drawPath(path, paint)
            }
            paint.style = Paint.Style.FILL
            paint.color = selectionColor
            canvas.drawCircle(x(selected.getDouble("lon")), y(selected.getDouble("lat")), 5f, paint)
        }
    }
}
