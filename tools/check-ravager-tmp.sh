set -e
npm run build >/tmp/rav-build.log
export URL=http://127.0.0.1:5322
PORT=5322 node src/server/main.ts &
server=$!
trap 'kill "$server"' EXIT
sleep 1
SHOTS=1 npm run test:browser
npm run test:multiplayer