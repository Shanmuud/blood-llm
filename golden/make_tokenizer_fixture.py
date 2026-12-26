# Writes golden/tokenizer.json: [texts, SmolLM2 token ids] from Hugging Face's own tokenizer. Run once; commit the result.
# pip install tokenizers; curl -L https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct/resolve/main/tokenizer.json -o tok.json
import json, random, sys
from tokenizers import Tokenizer
T = Tokenizer.from_file(sys.argv[1]); R = random.Random(1)
X = ["What is the capital of France?", "I'm sure they've said we'll go, isn't it?", "  two  spaces\n\nand\tnewlines \n", "x=12345;y[0]+=3.14e-10",
     "<|im_start|>user\nHi<|im_end|>\n", "", "a", " ", "\n", "'s 're '", "don't  STOP!!! ...", "def f(x):\n    return x**2  # ok\n", "{\"hour\": 7, \"label\": \"gym\"}"]
A = " \t\nabcdefghijklmnopqrstuvwxyzABCXYZ0123456789'.,!?-_()[]{}<>|/\\\"#@$%&*+=~`;:     eeetaoin"
for _ in range(400): X.append(''.join(R.choice(A) for _ in range(R.randint(1, 60))))
W = open('script/gate.mjs', encoding='utf8', newline='').read()
for _ in range(200): k = R.randrange(len(W) - 200); X.append(W[k:k + R.randint(5, 180)])
X = [x for x in X if x.isascii()]
json.dump([X, [T.encode(x, add_special_tokens=False).ids for x in X]], open('golden/tokenizer.json', 'w', newline='\n'))
print(len(X), 'texts')
