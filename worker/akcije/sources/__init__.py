from .eurospin import Eurospin
from .hofer import Hofer
from .jager import Jager
from .lidl import Lidl
from .mercator import Mercator
from .spar import Spar
from .tus import Tus

MODULES = {m.slug: m for m in (Lidl, Spar, Hofer, Eurospin, Mercator, Jager, Tus)}
