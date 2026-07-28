.PHONY: help install dev build preview lint typecheck test \
        import extract pipeline pipeline-overpass probe status clean-osm

COUNTRY ?= austria
REGION  ?= valmeinier

help: ## 📖 Zeigt diese Hilfe an
	@echo ""
	@echo "╔══════════════════════════════════════════════════════════╗"
	@echo "║                  Repère — Makefile                       ║"
	@echo "╚══════════════════════════════════════════════════════════╝"
	@echo ""
	@echo "  Entwicklung"
	@echo "    make install            Abhängigkeiten installieren"
	@echo "    make dev                Entwicklungsserver starten"
	@echo "    make build              Produktionsbuild"
	@echo "    make preview            Produktionsbuild lokal starten"
	@echo ""
	@echo "  Prüfen"
	@echo "    make lint               ESLint"
	@echo "    make typecheck          TypeScript (App + Pipeline)"
	@echo "    make test               Vitest"
	@echo ""
	@echo "  Daten"
	@echo "    make import COUNTRY=austria   Länderarchiv holen (Geofabrik + osmium)"
	@echo "    make extract REGION=valmeinier  Gebietsausschnitt aus dem Archiv"
	@echo "    make pipeline REGION=valmeinier POIs erzeugen (aus dem Ausschnitt)"
	@echo "    make pipeline-overpass        POIs über Overpass (Entwicklung)"
	@echo "    make status                   Zustand der Länderarchive"
	@echo "    make probe                    Overpass node-vs-nwr vergleichen"
	@echo "    make clean-osm                Zwischendateien der Ausschnitte löschen"
	@echo ""
	@echo "  Der Weg für echte Läufe:  import → extract → pipeline"
	@echo "  Overpass ist nur Entwicklungswerkzeug (docs/PLAN.md E7)."
	@echo ""

install: ## 📦 Abhängigkeiten installieren
	pnpm install

dev: ## 🔥 Entwicklungsserver
	pnpm dev

build: ## 🔨 Produktionsbuild
	pnpm build

preview: ## 👀 Produktionsbuild lokal starten
	pnpm preview

lint: ## 🧹 ESLint
	pnpm lint

typecheck: ## 🔎 TypeScript prüfen (App + Pipeline)
	pnpm typecheck

test: ## 🧪 Vitest
	pnpm test

import: ## 🌍 Länderarchiv holen — make import COUNTRY=france
	./scripts/import-country.sh $(COUNTRY)

extract: ## ✂️  Gebietsausschnitt — make extract REGION=valmeinier
	./scripts/extract-region.sh $(REGION)

pipeline: ## ⚙️  POIs aus dem Gebietsausschnitt erzeugen
	pnpm pipeline --region=$(REGION) --source=osmium

pipeline-overpass: ## ⚙️  POIs über Overpass (langsam, unzuverlässig)
	pnpm pipeline --region=$(REGION) --source=overpass

status: ## 📊 Zustand der Länderarchive
	@node -e "\
	const fs=require('fs');\
	let s;try{s=JSON.parse(fs.readFileSync('public/data/status.json','utf8'))}catch{console.log('  Noch kein Import gelaufen.');process.exit(0)};\
	console.log('');console.log('  Stand: '+s.updatedAt);console.log('');\
	for(const c of Object.values(s.countries)){\
	  console.log('  '+(c.ok?'✓':'✗')+' '+c.country.padEnd(10)+\
	    (c.ok?(c.filteredBytes/1048576).toFixed(1)+' MB  '+c.objects+' Objekte':c.error));\
	  console.log('    '+c.finishedAt);\
	}\
	console.log('');"
	@ls -1 data/osm/*.osm.pbf 2>/dev/null | sed 's|^|  Archiv: |' || true

probe: ## 🔬 Overpass node-vs-nwr vergleichen
	pnpm probe:overpass --radius=18

clean-osm: ## 🧽 Zwischendateien der Gebietsausschnitte löschen
	rm -rf data/osm/regions
	@echo "Ausschnitte gelöscht. Länderarchive in data/osm/ bleiben."
