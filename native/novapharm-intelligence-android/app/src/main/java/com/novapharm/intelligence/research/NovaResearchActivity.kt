package com.novapharm.intelligence.research

import android.app.Activity
import android.os.Bundle

/**
 * Offline, read-only Android demonstration shell.
 * Not a signed production NovaPharm Intelligence application or a model service.
 * No network permission, medicine evidence, customer data or local persistent storage.
 */
class NovaResearchActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        showHome()
    }
    private var atlasOpen = false
    private var researchRegisterOpen = false

    private fun showHome() {
        atlasOpen = false
        researchRegisterOpen = false
        val root = android.widget.LinearLayout(this).apply { orientation = android.widget.LinearLayout.VERTICAL }
        root.addView(android.widget.Button(this).apply {
            text = "Atlas — global healthcare intelligence"
            setOnClickListener {
                atlasOpen = true
                setContentView(NovaAtlasV3Screen.create(this@NovaResearchActivity, ::showHome))
            }
        })
        root.addView(android.widget.Button(this).apply {
            text = "AI & Science Research — offline register"
            setOnClickListener {
                researchRegisterOpen = true
                setContentView(NovaUnifiedResearchScreen.create(this@NovaResearchActivity, ::showHome))
            }
        })
        root.addView(NovaSparseCircuitResearchScreen.create(this, summary = null),
            android.widget.LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)
    }

    @Deprecated("Compatibility with the existing research preview activity")
    override fun onBackPressed() {
        if (atlasOpen || researchRegisterOpen) showHome() else super.onBackPressed()
    }
}
