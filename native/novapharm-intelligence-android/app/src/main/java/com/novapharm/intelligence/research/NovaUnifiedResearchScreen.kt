package com.novapharm.intelligence.research

import android.app.Activity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import android.text.Editable
import android.text.TextWatcher
import org.json.JSONObject

/** Local read-only catalogue; no model execution, network, storage or authority. */
object NovaUnifiedResearchScreen {
    private data class Row(val id: String, val group: String, val title: String, val tracker: Int, val stage: String)
    private data class Snapshot(val date: String, val rows: List<Row>)
    private fun load(activity: Activity): Snapshot? = runCatching {
        val bytes = activity.assets.open("unified-ai-research-register.json").use { input ->
            val data = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                require(data.size() + count <= 262144)
                data.write(buffer, 0, count)
            }
            data.toByteArray()
        }
        val root = JSONObject(bytes.toString(Charsets.UTF_8))
        require(root.getInt("schemaVersion") == 1)
        for (key in listOf("executionEnabled", "productionCertified", "agiDemonstrated", "quantumHardwareVerified")) {
            require(root.get(key) == false)
        }
        val source = root.getJSONArray("milestones")
        require(source.length() == 40)
        val rows = (0 until source.length()).map { i ->
            val item = source.getJSONObject(i)
            require(item.get("productionAccepted") == false)
            Row(item.getString("id"), item.getString("workstream"), item.getString("title"),
                item.getInt("tracker"), item.getString("sourceStage"))
        }
        require(rows.map { it.id }.toSet().size == 40)
        Snapshot(root.getString("snapshot"), rows)
    }.getOrNull()

    fun create(activity: Activity, onBack: () -> Unit): View {
        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            val padding = (16 * resources.displayMetrics.density).toInt()
            setPadding(padding, padding, padding, padding)
        }
        root.addView(Button(activity).apply { text = "Back to Intelligence"; setOnClickListener { onBack() } })
        root.addView(TextView(activity).apply {
            text = "AI & Science Research"; textSize = 24f
            if (android.os.Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
        })
        root.addView(TextView(activity).apply {
            text = "Offline research snapshot. No model or hardware execution. Source maturity is not production acceptance."
        })
        val snapshot = load(activity)
        if (snapshot == null) {
            root.addView(TextView(activity).apply { text = "Research snapshot unavailable or invalid. No capability is enabled." })
            return root
        }
        root.addView(TextView(activity).apply { text = "Snapshot: " + snapshot.date })
        val filter = Spinner(activity)
        val groups = listOf("All") + snapshot.rows.map { it.group }.distinct().sorted()
        filter.adapter = ArrayAdapter(activity, android.R.layout.simple_spinner_dropdown_item, groups)
        filter.contentDescription = "Research workstream"
        root.addView(filter)
        val search = EditText(activity).apply { hint = "Search research requirements"; setSingleLine(true) }
        root.addView(search)
        val count = TextView(activity).apply { accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }
        root.addView(count)
        val rows = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        root.addView(ScrollView(activity).apply { addView(rows) },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        fun render() {
            val selected = filter.selectedItem?.toString() ?: "All"
            val query = search.text.toString().trim()
            val matching = snapshot.rows.filter { row ->
                (selected == "All" || selected == row.group) &&
                    listOf(row.id, row.group, row.title, row.stage, row.tracker.toString()).any { it.contains(query, ignoreCase = true) }
            }
            count.text = "${matching.size} of ${snapshot.rows.size} requirements"
            rows.removeAllViews()
            for (row in matching) rows.addView(TextView(activity).apply {
                text = "${row.title}\n${row.id} · ${row.group} · #${row.tracker}\n${row.stage} · Production not accepted"
                textSize = 16f
                setPadding(0, 12, 0, 12)
            })
            if (matching.isEmpty()) rows.addView(TextView(activity).apply { text = "No matching research requirements." })
        }
        filter.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) = render()
            override fun onNothingSelected(parent: AdapterView<*>?) = render()
        }
        search.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = render()
            override fun afterTextChanged(s: Editable?) {}
        })
        render()
        return root
    }
}
