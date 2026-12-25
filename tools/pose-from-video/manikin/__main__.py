"""`python -m manikin job.json`: see run.py. (Kept apart: worker processes cannot import a package's `__main__`.)"""
from .run import main

main()
