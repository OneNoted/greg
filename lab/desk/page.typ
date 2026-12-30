#import "@preview/cmarker:0.1.10"
#import "@preview/mitex:0.2.8": mitex, mi
#import "@preview/cetz:0.5.3"
#import "@preview/fletcher:0.6.0" as fletcher: diagram, node, edge
#import "@preview/physica:0.9.8": *
#import "@preview/lilaq:0.7.0" as lq

#let is-card = sys.inputs.at("card", default: "") != ""
#let ink = rgb("#111111")
#let hair = rgb("#9a9a9a")
#let soft = rgb("#f2f2f2")

#let picture(source, alt: none, ..more) = align(center, block(breakable: false, layout(room => {
  let whole = image(source, alt: alt)
  let size = measure(whole)
  let most = if is-card { 250pt } else { 320pt }
  let scale = calc.min(room.width / size.width, most / size.height, 1.6)
  image(source, alt: alt, width: size.width * scale)
})))

#let sheet(title: "", body) = {
  set page(..if is-card { (width: 412pt, height: auto, margin: (x: 17pt, y: 14pt)) } else { (paper: "a4", margin: (x: 22mm, y: 20mm), numbering: "1") })
  set text(font: ("Libertinus Serif", "Noto Color Emoji"), size: if is-card { 12.5pt } else { 11pt }, fill: ink)
  set par(leading: 0.6em, spacing: 0.95em, justify: true)
  set list(marker: [•], spacing: 0.7em)
  set enum(numbering: "1.", spacing: 0.75em)
  set table(stroke: (_, y) => (bottom: if y == 0 { 0.9pt + ink } else { 0.5pt + hair }, top: if y == 0 { 0.9pt + ink }), inset: (x: 7pt, y: 6pt), )
  set line(stroke: 0.6pt + ink)
  show heading: it => block(above: 1.25em, below: 0.65em, sticky: true, { if is-card { place(left + top, dx: -16pt, dy: 1pt, rect(width: 3pt, height: 3pt, fill: rgb("#ff00ff"))) }; text(size: if it.level < 3 { 1.12em } else { 1em }, weight: "bold", it.body) })
  show math.equation: set text(font: "New Computer Modern Math", size: 1em)
  show math.equation.where(block: true): set block(above: 0.95em, below: 0.95em, breakable: false)
  show table: set par(justify: false)
  show table.cell.where(y: 0): set text(weight: "bold")
  show table: it => align(center, block(breakable: false, { set align(start); it }))
  show math.equation: it => { show box: set box(stroke: ink); it }
  show raw: set text(font: "JetBrains Mono", size: 0.88em)
  show raw.where(block: true): it => block(width: 100%, fill: soft, inset: 9pt, radius: 5pt, it)
  show raw.where(block: false): it => box(fill: soft, inset: (x: 3pt), outset: (y: 3pt), radius: 2.5pt, it)
  show link: underline
  show quote.where(block: true): it => block(stroke: (left: 1.5pt + hair), inset: (left: 10pt, y: 3pt), it.body)
  if title != "" { block(below: 0.9em, text(size: 1.4em, weight: "bold", title)) }
  body
}

#let markdown(source) = cmarker.render(source, math: mitex, h1-level: 1, raw-typst: false, heading-labels: none, scope: (image: picture, rule: line(length: 100%, stroke: 0.6pt + hair)))
