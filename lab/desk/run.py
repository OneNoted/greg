import ast
import linecache
import logging
import pathlib
import sys
import time
import traceback
import warnings

began = time.time()


def prepared(source):
    if 'manim' in source:
        import manim
        for kind in (manim.Text, manim.MarkupText, manim.Paragraph):
            kind.set_default(font='Inter')
    if 'schemdraw' in source:
        import schemdraw
        import schemdraw.elements
        schemdraw.elements.style(schemdraw.elements.STYLE_IEC)
        schemdraw.config(font='STIXGeneral', fontsize=15, lw=1.8, bgcolor='white')
        keep = schemdraw.Drawing.save
        schemdraw.Drawing.save = lambda drawing, name, transparent=False, dpi=230: keep(drawing, name, transparent=False, dpi=max(dpi, 230))
    if 'matplotlib' in source or 'schemdraw' in source or 'figures' in source or 'rays' in source:
        import matplotlib.figure
        import taste
        save = matplotlib.figure.Figure.savefig

        def saved(figure, name, *more, **options):
            answer = save(figure, name, *more, **options)
            try:
                told = taste.crowded(figure)
            except Exception:
                told = []
            if told:
                print(f'{name}: {"; ".join(told)}')
            return answer

        matplotlib.figure.Figure.savefig = saved


warnings.filterwarnings('ignore')
logging.getLogger('matplotlib').setLevel(logging.ERROR)
failed = False
sys.path[0] = '/work'
sys.path.append('/desk')
try:
    source = pathlib.Path('/tmp/code.py').read_text()
    linecache.cache['code.py'] = (len(source), None, source.splitlines(True), 'code.py')
    prepared(source)
    tree = ast.parse(source, 'code.py')
    last = ast.Expression(tree.body.pop().value) if tree.body and isinstance(tree.body[-1], ast.Expr) else None
    scope = {'__name__': '__main__'}
    exec(compile(tree, 'code.py', 'exec'), scope)
    if last:
        value = eval(compile(last, 'code.py', 'eval'), scope)
        if value is not None and 'matplotlib' not in repr(type(value)) + repr(value)[:300]:
            print(value)
except SystemExit as end:
    failed = bool(end.code)
except BaseException as error:
    failed = True
    trace = error.__traceback__
    while trace and trace.tb_frame.f_code.co_filename != 'code.py':
        trace = trace.tb_next
    print(''.join(traceback.format_exception(type(error), error, trace, limit=6)))

plots = sys.modules.get('matplotlib.pyplot')
if plots and plots.get_fignums() and not any(path.stat().st_mtime >= began - 1 for path in pathlib.Path('.').rglob('*') if path.suffix in {'.png', '.jpg', '.svg', '.pdf', '.gif'}):
    for number in plots.get_fignums():
        plots.figure(number).savefig(f'figure-{number}.png')
sys.exit(failed)
