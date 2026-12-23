_script := home_directory() / ".claude/skills/browser/open.sh"
export OPENER := env("OPENER", if path_exists(_script) == "true" { _script } else if os() == "macos" { "open" } else { "xdg-open" })

# Show all commands, and the address of the garden when it runs
default:
    @just --list --unsorted
    @echo; url=$(node tools/dev.ts url 2>/dev/null) && echo "The garden runs: $url" || echo "The garden does not run."

# Start the garden on a free port, without his mind, and open it. It follows changes in the code
dev:
    @[ -d node_modules ] || npm ci
    @node tools/dev.ts

# Make a new world with its own number, in its own folder. Nothing that exists is changed
new number='':
    @[ -d node_modules ] || npm ci
    @node tools/new.ts {{number}}

# Open the garden in the browser
web:
    @url=$(node tools/dev.ts url) && echo "$url" && "$OPENER" "$url"

# Open the garden with the admin page over it. It has its own address, only on this computer
admin:
    @url=$(node tools/dev.ts admin) && echo "$url" && "$OPENER" "$url"

# Open the page that explains all parts
docs:
    @"$OPENER" "{{justfile_directory()}}/docs/how-it-works.html"

# End the garden. His world is saved first
stop:
    @node tools/dev.ts stop

# Types, tests and build: all must pass before a commit
check:
    npm run check
    npm test
    npm run build

# Make the pictures of the docs again
pictures:
    npm run build
    npm run pictures
