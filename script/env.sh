# Sourced by the other scripts: puts Blood and LLVM on PATH if they are installed in the usual places.
for d in "$HOME/.blood/bin" "/c/Program Files/LLVM/bin" "/opt/homebrew/opt/llvm/bin" "/opt/homebrew/opt/lld/bin"; do
  [ -d "$d" ] && PATH="$d:$PATH"
done
export PATH
