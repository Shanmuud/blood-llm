# The BLiMP word-frequency baseline, as the research scored it (blimp_sum.py): a sentence is worth the sum of its
# words' Zipf frequencies, the higher one wins, a tie is half. No model. Reads [[good, bad], ...] as JSON on stdin.
import json
import re
import sys
from importlib.metadata import version

from wordfreq import zipf_frequency

PINNED = "3.1.1"
if version("wordfreq") != PINNED:
    sys.exit(f"wordfreq {PINNED} is pinned (grammar/requirements.txt), found {version('wordfreq')}")


def score(sentence):
    return sum(zipf_frequency(word, "en") for word in re.findall(r"[a-z']+", sentence.lower()))


total = 0.0
for good, bad in json.load(sys.stdin):
    a, b = score(good), score(bad)
    total += 1.0 if a > b else 0.5 if a == b else 0.0
print(total)
