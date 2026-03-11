#!/bin/bash

# 🍷 PrestigeBottles - Test Script
# Test la configuration et les endpoints du système

echo "🍷 PrestigeBottles - System Test Suite"
echo "======================================"
echo ""

# Couleurs
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

test_count=0
pass_count=0
fail_count=0

# Function pour tester
run_test() {
    local name=$1
    local command=$2
    local expected=$3

    ((test_count++))
    echo -n "Test $test_count: $name... "

    result=$(eval "$command" 2>&1)

    if [[ $result == *"$expected"* ]] || [[ $? -eq 0 ]]; then
        echo -e "${GREEN}✅ PASS${NC}"
        ((pass_count++))
    else
        echo -e "${RED}❌ FAIL${NC}"
        echo "  └─ Output: $result"
        ((fail_count++))
    fi
}

# Test 1: Ollama Server
echo "🔧 Infrastructure Tests"
run_test "Ollama server running" "curl -s http://localhost:11434/api/tags" "models"

# Test 2: Backend Health
echo ""
echo "🏥 Backend Health Checks"
run_test "Backend responding on port 3001" "curl -s http://localhost:3001/api/health" "status"
run_test "Ollama health check" "curl -s http://localhost:3001/api/health/ollama" "healthy"

# Test 3: API Endpoints
echo ""
echo "🔌 API Endpoints"
run_test "GET /api/bottles endpoint exists" "curl -s -I http://localhost:3001/api/bottles" "200"
run_test "GET /api/health endpoint exists" "curl -s -I http://localhost:3001/api/health" "200"
run_test "POST /api/ocr/scan endpoint exists" "curl -s -I -X OPTIONS http://localhost:3001/api/ocr/scan" "200"

# Test 4: Frontend
echo ""
echo "🎨 Frontend"
run_test "Frontend on port 3000" "curl -s http://localhost:3000" "html"

# Résumé
echo ""
echo "======================================"
echo "Test Results:"
echo -e "  ${GREEN}✅ Passed: $pass_count${NC}"
echo -e "  ${RED}❌ Failed: $fail_count${NC}"
echo "  Total: $test_count"
echo "======================================"

if [ $fail_count -eq 0 ]; then
    echo -e "${GREEN}🎉 All tests passed! System is ready.${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Open http://localhost:3000/dashboard/cave"
    echo "2. Click '+ Ajouter'"
    echo "3. Photograph a wine bottle label"
    echo "4. Watch the AI recognize it!"
    exit 0
else
    echo -e "${RED}⚠️  Some tests failed. Check configuration.${NC}"
    echo ""
    echo "Troubleshooting:"
    echo "- Is Ollama running? → ollama serve"
    echo "- Is PrestigeBottles running? → npm run dev"
    echo "- Check the logs above ↑"
    exit 1
fi
