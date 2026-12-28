$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AssetsDir = Join-Path $ScriptDir "assets"
New-Item -ItemType Directory -Force -Path $AssetsDir | Out-Null

function New-Color([int]$a, [int]$r, [int]$g, [int]$b) {
    return [System.Drawing.Color]::FromArgb($a, $r, $g, $b)
}

function Draw-AuraEmblem([System.Drawing.Graphics]$g, [float]$cx, [float]$cy, [float]$scale) {
    # Outer soft purple-cyan aura bloom
    $bloomR = 195.0 * $scale
    $bloomPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $bloomPath.AddEllipse($cx - $bloomR, $cy - $bloomR, $bloomR * 2, $bloomR * 2)
    $bloomBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($bloomPath)
    $bloomBrush.CenterColor = New-Color 125 168 85 247
    $bloomBrush.SurroundColors = @((New-Color 0 6 8 13))
    $g.FillPath($bloomBrush, $bloomPath)

    # Dashed hexagon perimeter connecting the 6 sound nodes
    $hexR = 160.0 * $scale
    $angles = @(-90, -30, 30, 90, 150, 210)
    $pts = New-Object 'System.Drawing.PointF[]' 6
    for ($i = 0; $i -lt 6; $i++) {
        $rad = $angles[$i] * [Math]::PI / 180.0
        $pts[$i] = New-Object System.Drawing.PointF(
            ($cx + [float]([Math]::Cos($rad) * $hexR)),
            ($cy + [float]([Math]::Sin($rad) * $hexR))
        )
    }
    $hexPen = New-Object System.Drawing.Pen((New-Color 55 255 255 255), (4.0 * $scale))
    $hexPen.DashPattern = @(2.8, 2.2)
    $g.DrawPolygon($hexPen, $pts)

    # Main glowing gradient ring
    $ringR = 136.0 * $scale
    $ringRect = New-Object System.Drawing.RectangleF(($cx - $ringR), ($cy - $ringR), ($ringR * 2), ($ringR * 2))
    $ringBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $ringRect,
        (New-Color 255 34 211 238),
        (New-Color 255 244 114 182),
        45.0
    )
    $cb = New-Object System.Drawing.Drawing2D.ColorBlend
    $cb.Positions = @(0.0, 0.5, 1.0)
    $cb.Colors = @(
        (New-Color 255 34 211 238),
        (New-Color 255 168 85 247),
        (New-Color 255 244 114 182)
    )
    $ringBrush.InterpolationColors = $cb
    $ringPen = New-Object System.Drawing.Pen($ringBrush, (14.5 * $scale))
    $g.DrawEllipse($ringPen, $ringRect)

    # 6 Perimeter Sound Node Dots (White, Pink, Brown, Rain, Wind, Ocean)
    $nodeColors = @(
        (New-Color 255 248 250 252),
        (New-Color 255 244 114 182),
        (New-Color 255 245 158 11),
        (New-Color 255 6 182 212),
        (New-Color 255 16 185 129),
        (New-Color 255 59 130 246)
    )
    $dotR = 12.5 * $scale
    for ($i = 0; $i -lt 6; $i++) {
        $p = $pts[$i]
        $glowR = $dotR * 2.1
        $glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
        $glowPath.AddEllipse($p.X - $glowR, $p.Y - $glowR, $glowR * 2, $glowR * 2)
        $glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath)
        $c = $nodeColors[$i]
        $glowBrush.CenterColor = New-Color 120 $c.R $c.G $c.B
        $glowBrush.SurroundColors = @((New-Color 0 $c.R $c.G $c.B))
        $g.FillPath($glowBrush, $glowPath)

        $dotBrush = New-Object System.Drawing.SolidBrush($c)
        $g.FillEllipse($dotBrush, $p.X - $dotR, $p.Y - $dotR, $dotR * 2, $dotR * 2)
    }

    # Shadowy center socket
    $sockR = 18.0 * $scale
    $sockBrush = New-Object System.Drawing.SolidBrush((New-Color 180 5 8 15))
    $sockPen = New-Object System.Drawing.Pen((New-Color 45 255 255 255), (2.0 * $scale))
    $g.FillEllipse($sockBrush, $cx - $sockR, $cy - $sockR, $sockR * 2, $sockR * 2)
    $g.DrawEllipse($sockPen, $cx - $sockR, $cy - $sockR, $sockR * 2, $sockR * 2)

    # Luminous Sound Blend Orb (upper-right quadrant)
    $orbX = $cx + 44.0 * $scale
    $orbY = $cy - 44.0 * $scale
    $orbHaloR = 56.0 * $scale
    $orbPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $orbPath.AddEllipse($orbX - $orbHaloR, $orbY - $orbHaloR, $orbHaloR * 2, $orbHaloR * 2)
    $orbGlow = New-Object System.Drawing.Drawing2D.PathGradientBrush($orbPath)
    $orbGlow.CenterColor = New-Color 190 255 255 255
    $orbGlow.SurroundColors = @((New-Color 0 192 132 252))
    $g.FillPath($orbGlow, $orbPath)

    $orbCoreR = 23.0 * $scale
    $whiteBrush = New-Object System.Drawing.SolidBrush((New-Color 255 255 255 255))
    $g.FillEllipse($whiteBrush, $orbX - $orbCoreR, $orbY - $orbCoreR, $orbCoreR * 2, $orbCoreR * 2)
    $orbRimR = 37.0 * $scale
    $orbRimPen = New-Object System.Drawing.Pen((New-Color 115 255 255 255), (4.0 * $scale))
    $g.DrawEllipse($orbRimPen, $orbX - $orbRimR, $orbY - $orbRimR, $orbRimR * 2, $orbRimR * 2)
}

# 1. Generate 512x512 Full-Bleed High-Res Play Store Icon (Google Play requires opaque square; Play masks corners automatically)
$iconBmp = New-Object System.Drawing.Bitmap(512, 512, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$ig = [System.Drawing.Graphics]::FromImage($iconBmp)
$ig.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$ig.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$ig.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

$bgRect = New-Object System.Drawing.Rectangle(0, 0, 512, 512)
$bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $bgRect,
    (New-Color 255 22 20 58),
    (New-Color 255 6 8 14),
    60.0
)
$ig.FillRectangle($bgBrush, $bgRect)
Draw-AuraEmblem -g $ig -cx 256.0 -cy 256.0 -scale 1.0
$ig.Dispose()

$IconPath = Join-Path $AssetsDir "icon-512x512.png"
$iconBmp.Save($IconPath, [System.Drawing.Imaging.ImageFormat]::Png)
$iconBmp.Dispose()

# 2. Generate 1024x500 Google Play Feature Graphic
$featBmp = New-Object System.Drawing.Bitmap(1024, 500, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$fg = [System.Drawing.Graphics]::FromImage($featBmp)
$fg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$fg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

$fRect = New-Object System.Drawing.Rectangle(-2, -2, 1028, 504)
$fBg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $fRect,
    (New-Color 255 10 14 26),
    (New-Color 255 24 16 48),
    25.0
)
$fg.FillRectangle($fBg, $fRect)

# Ambient decorative aurora glow on right
$ambPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$ambPath.AddEllipse(480, -80, 620, 620)
$ambBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($ambPath)
$ambBrush.CenterColor = New-Color 55 34 211 238
$ambBrush.SurroundColors = @((New-Color 0 10 14 26))
$fg.FillPath($ambBrush, $ambPath)

Draw-AuraEmblem -g $fg -cx 235.0 -cy 250.0 -scale 0.88

$fontTitle = New-Object System.Drawing.Font("Segoe UI", 54, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fontSub   = New-Object System.Drawing.Font("Segoe UI Semibold", 25, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fontDesc  = New-Object System.Drawing.Font("Segoe UI", 18, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$fontPill  = New-Object System.Drawing.Font("Segoe UI Semibold", 15, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)

$titleBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.RectangleF(445, 130, 340, 70)),
    (New-Color 255 255 255 255),
    (New-Color 255 192 132 252),
    0.0
)
$whiteText = New-Object System.Drawing.SolidBrush((New-Color 255 241 245 249))
$mutedText = New-Object System.Drawing.SolidBrush((New-Color 255 148 163 184))
$cyanText  = New-Object System.Drawing.SolidBrush((New-Color 255 103 232 249))

$fg.DrawString("A U R A", $fontTitle, $titleBrush, 448, 126)
$fg.DrawString("Soundscape Blender & Smart Alarm", $fontSub, $whiteText, 450, 198)
$fg.DrawString("Real-time procedural nature & noise synthesis, sunrise wake light,", $fontDesc, $mutedText, 450, 244)
$fg.DrawString("custom wake melodies, and smart missions — 100% offline.", $fontDesc, $mutedText, 450, 270)

$pills = @("100% Offline DSP", "Sunrise Wake Light", "Zero Ads or Tracking")
$px = 452
foreach ($label in $pills) {
    $sz = $fg.MeasureString($label, $fontPill)
    $pw = [int]($sz.Width + 26)
    $ph = 34
    $pillRect = New-Object System.Drawing.Rectangle($px, 326, $pw, $ph)
    $pillFill = New-Object System.Drawing.SolidBrush((New-Color 38 34 211 238))
    $pillBorder = New-Object System.Drawing.Pen((New-Color 110 34 211 238), 1.5)
    $fg.FillRectangle($pillFill, $pillRect)
    $fg.DrawRectangle($pillBorder, $pillRect)
    $fg.DrawString($label, $fontPill, $cyanText, ($px + 13), 333)
    $px += $pw + 12
}

$fg.Dispose()
$FeatPath = Join-Path $AssetsDir "feature-graphic-1024x500.png"
$featBmp.Save($FeatPath, [System.Drawing.Imaging.ImageFormat]::Png)
$featBmp.Dispose()

Write-Host "[OK] Generated: $IconPath" -ForegroundColor Green
Write-Host "[OK] Generated: $FeatPath" -ForegroundColor Green
