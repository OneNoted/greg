import matplotlib
matplotlib.use('agg')
import matplotlib.pyplot
import numpy, pandas, scipy.optimize, sympy

matplotlib.pyplot.plot([1, 2])
matplotlib.pyplot.savefig('/tmp/warm.png')
