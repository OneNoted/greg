import ast
import re

READ = '''() => {
  const seen = new Map()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const [node, el] = [walker.currentNode, walker.currentNode.parentElement]
    if (!node.data.trim() || el.closest('script,style') || !el.checkVisibility()) continue
    const style = getComputedStyle(el), block = el.closest('[aria-label]') ?? el.closest('h1,h2,h3,h4,p,li,td,text,div,section') ?? el
    const text = style.textTransform === 'uppercase' ? node.data.toUpperCase() : node.data
    const one = seen.get(block) ?? { text: '', size: 0 }
    seen.set(block, { text: one.text + text, size: Math.max(one.size, parseFloat(style.fontSize)) })
  }
  return [...seen.values()].map(({ text, size }) => [text.replace(/\\s+/g, ' ').trim(), size])
}'''
ADVICE = 'This is the look of every page that a machine makes. No small line in capitals above a title, no 01 02 03, no slashes, dots or bars between words, no made-up labels. Say it once, in the title and in normal writing, or leave it out'
CREAM = 'The background is the cream paper of every page that a machine makes. Take a colour that comes from the subject'


def numbered(text):
    return re.match(r'0\d(?!\d)(\s*$|\s*[/|·•.:—–-]?\s*[^\W\d])', text)


def divided(text):
    return len(text) <= 70 and re.search(r'[^\W\d]\w*\s+[/|·•]\s+[^\W\d]|\s//\s', text)


def shouted(text):
    letters = [letter for letter in text if letter.isalpha()]
    return len(letters) > 4 and ''.join(letters).isupper() and len(text) <= 60


def complaints(texts):
    texts = [(text.strip(), size) for text, size in texts if text and text.strip()]
    biggest = max((size for _, size in texts), default=0)
    counts = {text for text, _ in texts if numbered(text)}
    found = [text for text, _ in texts if text in counts and (len(counts) > 1 or len(text) > 2) or divided(text)]
    loud = [text for text, size in texts if shouted(text) and (size < 0.6 * biggest if biggest else True)]
    found += loud if biggest or len(set(loud)) > 1 else []
    found = list(dict.fromkeys(found))
    return [f'{", ".join(f"“{text[:40]}”" for text in found[:5])}: {ADVICE}'] if found else []


def background(picture):
    with_edges = picture.convert('RGB').resize((64, 36))
    corners = [with_edges.getpixel(at) for at in ((1, 1), (62, 1), (1, 34), (62, 34))]
    is_cream = lambda r, g, b: r >= 236 and g >= 228 and 7 <= r - b <= 42 and r >= g >= b
    return [CREAM] if sum(is_cream(*corner) for corner in corners) >= 3 else []


def written_in(source):
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return []
    return [(node.value.replace('\n', ' '), 0) for node in ast.walk(tree) if isinstance(node, ast.Constant) and isinstance(node.value, str) and 1 < len(node.value) <= 90]


def crowded(figure):
    from matplotlib.text import Text
    renderer = figure.canvas.get_renderer()
    whole, seen = figure.bbox, []
    for text in figure.findobj(Text):
        said = text.get_text().strip()
        if not said or not text.get_visible() or text.get_rotation() % 90 or text.axes and not text.axes.get_visible():
            continue
        box = text.get_window_extent(renderer)
        if box.width > 1 and box.height > 1:
            seen.append((said.replace('\n', ' ')[:30], box, text.get_fontsize()))
    told = []
    for n, (said, box, _) in enumerate(seen):
        for other, against, _ in seen[n + 1:]:
            wide, high = min(box.x1, against.x1) - max(box.x0, against.x0), min(box.y1, against.y1) - max(box.y0, against.y0)
            if wide > 2 and high > 2 and wide * high > 0.12 * min(box.width * box.height, against.width * against.height):
                told.append(f'“{said}” and “{other}” lie on top of each other')
        if min(box.x1, whole.x1) - max(box.x0, whole.x0) < 0.9 * box.width or min(box.y1, whole.y1) - max(box.y0, whole.y0) < 0.8 * box.height:
            told.append(f'“{said}” is cut off at the edge')
    scale = min(1, 378 / (figure.get_figwidth() * 72), 230 / (figure.get_figheight() * 72))
    small = [said for said, _, size in seen if size * scale < 6.5]
    if small:
        told.append(f'“{small[0]}”{f" and {len(small) - 1} more" if len(small) > 1 else ""} will be too small to read on a page. Make the figure smaller, no wider than 7.2 inches, and leave the letters')
    return list(dict.fromkeys(told))[:6]
