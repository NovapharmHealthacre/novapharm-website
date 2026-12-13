package com.novapharm.intelligence.research

import android.animation.ValueAnimator
import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.graphics.drawable.StateListDrawable
import android.view.View
import android.view.ViewGroup
import android.view.animation.PathInterpolator
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.roundToInt

internal fun View.dp(value: Int) = (resources.displayMetrics.density * value).roundToInt()

/** A readable column on tablets, including landscape and split-window layouts. */
internal fun LinearLayout.padResearchColumn() {
    val inset = dp(20)
    val side = maxOf(inset, dp((resources.configuration.screenWidthDp - 720) / 2))
    setPadding(side, inset, side, inset)
}

/** Use the platform font and SP scaling, with tighter display lines and
 * a little more leading for multi-line supporting copy. */
internal fun TextView.researchType(sizeSp: Float, heading: Boolean = false) {
    textSize = sizeSp
    letterSpacing = when {
        sizeSp >= 28f -> -0.02f
        sizeSp >= 22f -> -0.012f
        else -> 0f
    }
    setLineSpacing(0f, if (heading) 1.02f else 1.12f)
    if (heading) {
        setTypeface(typeface, android.graphics.Typeface.BOLD)
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            setAccessibilityHeading(true)
        }
    }
}

/** Rounded native touch targets retain ripple, keyboard focus and selected state. */
internal fun Button.researchAction(prominent: Boolean = false) {
    val canvas = context.getColor(R.color.nova_research_canvas)
    val accent = context.getColor(R.color.nova_research_accent)
    val ink = context.getColor(R.color.nova_research_primary)
    val selected = intArrayOf(android.R.attr.state_selected)
    val normal = intArrayOf()
    val stroke = dp(2)
    fun shape(fill: Int, border: Int? = null) = GradientDrawable().apply {
        cornerRadius = dp(if (prominent) 26 else 16).toFloat()
        setColor(fill)
        if (border != null) setStroke(stroke, border)
    }
    val fill = if (prominent) accent else context.getColor(R.color.nova_research_group)
    val label = if (prominent) canvas else ink
    val states = StateListDrawable().apply {
        addState(intArrayOf(android.R.attr.state_focused, android.R.attr.state_selected), shape(accent, canvas))
        addState(intArrayOf(android.R.attr.state_focused), shape(fill, if (prominent) canvas else accent))
        addState(selected, shape(accent))
        addState(normal, shape(fill))
    }
    stateListAnimator = null
    elevation = 0f
    backgroundTintList = null
    background = RippleDrawable(ColorStateList.valueOf(0x24000000), states, shape(ink))
    setTextColor(ColorStateList(arrayOf(selected, normal), intArrayOf(canvas, label)))
    minHeight = dp(50)
    setPaddingRelative(dp(18), dp(12), dp(18), dp(12))
    layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
    ).apply { bottomMargin = dp(8) }
    researchType(17f)
    isAllCaps = false
    isSingleLine = false
}

/** Interruptible feedback for navigation and selection, never a content gate. */
internal fun View.revealSelection() {
    animate().cancel()
    translationY = 0f
    if (!ValueAnimator.areAnimatorsEnabled()) return
    translationY = dp(6).toFloat()
    animate().translationY(0f).setDuration(210).setInterpolator(PathInterpolator(0.2f, 0.8f, 0.25f, 1f)).start()
}

/** The reading direction determines which edge leads when entering or
 * returning from Atlas. Keep the small vertical settle for layer changes. */
internal fun View.revealDestination(returning: Boolean) {
    animate().cancel()
    translationX = 0f
    if (!ValueAnimator.areAnimatorsEnabled()) return
    val direction = if (resources.configuration.layoutDirection == View.LAYOUT_DIRECTION_RTL) -1 else 1
    translationX = (direction * dp(if (returning) -14 else 20)).toFloat()
    animate().translationX(0f).setDuration(320L)
        .setInterpolator(PathInterpolator(0.22f, 0.8f, 0.24f, 1f)).start()
}
