[0;1;32m●[0m ollama.service - Ollama Service
     Loaded: loaded (]8;;file://fedora/etc/systemd/system/ollama.service/etc/systemd/system/ollama.service]8;;; [0;1;32menabled[0m; preset: [0;1;38;5;185mdisabled[0m)
    Drop-In: /usr/lib/systemd/system/service.d
             └─]8;;file://fedora/usr/lib/systemd/system/service.d/10-timeout-abort.conf10-timeout-abort.conf]8;;
     Active: [0;1;32mactive (running)[0m since Wed 2026-03-11 13:59:31 CET; 34s ago
   Main PID: 101921 (ollama)
      Tasks: 13[0;38;5;245m (limit: 18662)[0m
     Memory: 20.1M (peak: 32.4M)
        CPU: 154ms
     CGroup: /system.slice/ollama.service
             └─[0;38;5;245m101921 /usr/local/bin/ollama serve[0m

Mar 11 13:59:31 fedora ollama[101921]: time=2026-03-11T13:59:31.888+01:00 level=INFO source=routes.go:1660 msg="Ollama cloud disabled: false"
Mar 11 13:59:31 fedora ollama[101921]: time=2026-03-11T13:59:31.889+01:00 level=INFO source=images.go:477 msg="total blobs: 1"
Mar 11 13:59:31 fedora ollama[101921]: time=2026-03-11T13:59:31.889+01:00 level=INFO source=images.go:484 msg="total unused blobs removed: 0"
Mar 11 13:59:31 fedora ollama[101921]: time=2026-03-11T13:59:31.889+01:00 level=INFO source=routes.go:1713 msg="Listening on 127.0.0.1:11434 (version 0.17.7)"
Mar 11 13:59:31 fedora ollama[101921]: time=2026-03-11T13:59:31.891+01:00 level=INFO source=runner.go:67 msg="discovering available GPUs..."
Mar 11 13:59:31 fedora ollama[101921]: time=2026-03-11T13:59:31.892+01:00 level=INFO source=server.go:430 msg="starting runner" cmd="/usr/local/bin/ollama runner --ollama-engine --port 36245"
Mar 11 13:59:31 fedora ollama[101921]: time=2026-03-11T13:59:31.959+01:00 level=INFO source=server.go:430 msg="starting runner" cmd="/usr/local/bin/ollama runner --ollama-engine --port 37353"
Mar 11 13:59:32 fedora ollama[101921]: time=2026-03-11T13:59:32.004+01:00 level=INFO source=runner.go:106 msg="experimental Vulkan support disabled.  To enable, set OLLAMA_VULKAN=1"
Mar 11 13:59:32 fedora ollama[101921]: time=2026-03-11T13:59:32.004+01:00 level=INFO source=types.go:60 msg="inference compute" id=cpu library=cpu compute="" name=cpu description=cpu libdirs=ollama driver="" pci_id="" type="" total="15.3 GiB" available="6.8 GiB"
Mar 11 13:59:32 fedora ollama[101921]: time=2026-03-11T13:59:32.004+01:00 level=INFO source=routes.go:1763 msg="vram-based default context" total_vram="0 B" default_num_ctx=4096
