THORNHOLD_PORT ?= 5181
export THORNHOLD_PORT

.PHONY: up local down logs status
up:
	docker compose up --build

local: export THORNHOLD_MODE = local
local: up

down:
	docker compose down

logs:
	docker compose logs --follow --tail=40

status:
	docker compose ps
