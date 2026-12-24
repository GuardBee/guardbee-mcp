# Records docs/check.gif:  cd examples/check && vhs check.tape
Output ../../docs/check.gif
Set Shell "bash"
Set FontSize 18
Set Width 1300
Set Height 620
Set Padding 24
Set Theme "Catppuccin Mocha"
Set TypingSpeed 40ms
Set Framerate 12
Set CursorBlink false

Hide
Type "./setup.sh && export npm_config_update_notifier=false PS1='$ ' LESS=-S" Enter
Type "npx -y @guardbee/mcp-config-auditor --help > /dev/null; export HOME=/tmp/guardbee-demo npm_config_cache=$HOME/.npm; clear" Enter
Sleep 8s
Show
Type "npx -y @guardbee/mcp-config-auditor discover --include-content-audit | less" Enter
Sleep 8s
Space
Sleep 5s
