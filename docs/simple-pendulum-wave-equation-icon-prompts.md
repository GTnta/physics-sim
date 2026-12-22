# 単振り子・単振動から波の式への一覧アイコン

生成方法: 組み込みの画像生成ツール。ケプラーの第三法則の既存画像を色・線幅の参照に使用し、各教材の現行表示に基づいて主題を絞った。

## 単振り子

採用画像: `assets/index-icons/simple-pendulum-generated.png`

### 生成プロンプト

> Create a new 1:1 raster index icon for a high-school physics teaching simulator titled simple pendulum. The reference image supplies only the color palette, flat white line treatment, and boldness of a small card icon; do not copy the ellipse or clocks. Full-bleed warm orange to golden-orange smooth subtle gradient, comparable to the reference, crisp warm-white foreground only, no exterior border. The main graphic is exactly one LARGE ordinary mathematical pendulum suspended from a single fixed pivot near upper center, with a short simple horizontal support bar (centered at x50%, y14%), a small pivot dot beneath the support centered at x50%, y18%, and a perfectly straight thin solid white string from the pivot to a single prominent solid white circular bob centered approximately at x78%, y70%. The pendulum is visibly tilted to the right of vertical. Show its possible back-and-forth swing with one clean dashed circular arc, centered exactly on that same pivot, from the symmetric left extreme (x22%, y70%) down to the lowest position (x50%, y77%) and back up to the center of the actual bob at right. The pendulum string length and the radius of the swing arc must be the same, so the solid bob is on the circular arc, not above or below it. Only one filled bob, no second point of suspension, no nail, no second string, no arrows, no clock, no labels, no axes, no formula, no additional ornament. Line width around 2.5–3 percent of the square, bob diameter about 12 percent, dashed arc with rounded dashes slightly thinner than string. Large and balanced simple subject, all essential marks inside the central 82% of the square so the site's rounded corner crop never cuts them. Flat icon graphic, not a photo or 3D. Optimize legibility at actual 54x54 pixels.

### 円弧の修正

> Precise scientific correction to this icon. Preserve the background, short support bar, small upper pivot, straight diagonal string and large white bob exactly as they are. Replace ONLY the dashed swing trajectory. Right now the dashed U hangs too far below the bob and implies a different radius, which is physically wrong. Construct the dashed portion of a true circle whose center is the small pivot dot at x50%, y21.7% of the square, and whose radius is exactly the center-to-center length of the string, about 55.2% of the square. The existing solid bob center is at (74.9%,70.9%). The dashed arc should start at its mirror position (25.1%,70.9%), curve down only very slightly to (50%,76.9%) at its lowest point, and then gently rise back to (74.9%,70.9%), ending invisibly underneath the middle of the solid bob. Specifically the lowest dashed segment must be about 7 percent of the square HIGHER than it currently is; it must lie one string length straight below the small support pivot. Intermediate anchors approximately (36%,75.1%) and (64%,75.1%). This creates a much shallower, shorter, symmetric dashed arc, with correctly radial geometry. Use uniform rounded white dashes like existing thickness, no solid stroke or dangling dashes outside this path. Everything else remains unchanged: no extra pendulum, no ghost dot, no markings or arrows, no text, same clean orange gradient and white pictogram. The bob should visibly lie exactly on the corrected curve.

### 線幅の修正

> Edit this already-correct pendulum thumbnail, only adjusting stroke thickness for actual 54x54-pixel readability. The diagonal string is currently visibly too thin in the site's card. Make the diagonal string as bold as the horizontal support bar at the top: about 34–36 pixels wide in this 1254 square, or around 1.5 CSS pixels in the 54px thumbnail. Thicken the white dashed arc to about 28–30 pixels, keeping its rounded dashes and clear orange gaps. Maintain the geometry of a shallow swing arc centered on the upper small pivot dot, with its low point one string length directly beneath the pivot. Keep the single circular bob and pivot, same specific coordinates, same support and same shallow arc from the left symmetric position into the solid bob at right. Preserve the orange-to-gold gradient and the current composition exactly. Do not create new lines, circles, paths or graphics; no text. Make the existing string and arc readily visible when viewed as a tiny icon.

### レビュー

- 内容: 釘のない1本の糸とおもり、1つの支点に絞った。初版の軌道が糸の長さに対して深すぎたため、円弧を浅く修正した。定量的な図ではなく一覧用の模式図として扱う。
- 見た目: 実寸で糸と点線が細く見えたため、それぞれ太くした。角丸での切れや意図しない線の追加がないことを確認した。

## 単振動から波の式へ

採用画像: `assets/index-icons/wave-equation-generated.png`

### 生成プロンプト

> Create a new square raster icon for a Japanese high-school physics simulator deriving the traveling sine-wave equation from delayed simple harmonic motion. Reference image provides ONLY the matching orange/gold subtle gradient, flat white foreground and bold small-thumbnail stroke style. No ellipses or clocks. Show exactly two simple, clean, vertically stacked WHITE sine-wave traces of the SAME amplitude and wavelength on one orange background. They represent two time graphs at the source and a delayed medium point, so the lower wave is shifted horizontally to the right by one quarter of a cycle, not magnified, not compressed, not damped. Suggested invisible geometry: both traces span x=11% to 89%, top centerheight y=31%, bottom centerheight y=72%, amplitude 11% of icon width, period about 56% of width. The top trace begins rising through its centerheight, with first crest at x25%, first trough at x53%, second crest at x81%. The lower trace begins at its first trough and rises, with first visible crest at x39%, trough at x67%; it is the identical sine shifted right 14% (second crest would be outside the trace). Between traces, use two small filled white dots at the first crests (top and bottom), fine dashed vertical guides from their centers into the space BETWEEN the graphs, and a clean SHORT HORIZONTAL LEFT-POINTING arrow in that gap, running from the later crest's x position (bottom graph) to the earlier crest's x position (top graph). This conveys the time delay. Keep the traces and arrow separated, no intersections or overlapping shapes other than the crest markers attached to their curves; use rounded stroke ends, both sine strokes equally thick and bold like reference (2.6–3% of square), arrow shaft about 2%, crest dots about 5%. No axes, grids, text, letters, equations, numbers, other objects, border, shadow or decorations. Do not crop the graphs. Balanced, legible composition with generous orange margins, and clearly identifiable two shifted periodic graphs even at the actual 54x54 px card size.

### 矢印の向きの修正

> Edit ONLY the small horizontal arrow in the middle of this exact square existing icon. It currently points LEFT. Change it to point RIGHT (→), with the arrow tail at the left dotted guide at x≈26.5% of the image and the single triangular arrowhead at the right dotted guide at x≈40%. The arrow should visually indicate passage of time from the upper/earlier crest toward the lower/later crest. Keep the horizontal arrow's position, length, white stroke, vertical dotted guides, both wave traces, crest dots, background color and gradient, relative layout, line widths, margins, and every other part of the artwork unchanged. Remove the left arrowhead entirely; there must be only one arrowhead, at the right end. No double arrow, no new text or graphics. Preserve the exact warm-orange icon style and 54px legibility.

### レビュー

- 内容: 2つの波形は時間軸方向にずれ、対応する山を右向きの矢印で結ぶ。波源で現れた山が注目点に遅れて現れる方向を示す。波形は定量的な比較図ではなく、時間差を示す模式図。
- 見た目: 白線とオレンジ系背景に絞り、54pxでも2本の波形と対応時刻を結ぶ部分が読める。線のはみ出し、別の矢印、文字による混雑がない。
