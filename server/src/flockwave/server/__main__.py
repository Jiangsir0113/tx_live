import sys

if __name__ == "__main__":
    if sys.argv[1:2] == ["--tx-apj"]:
        from flockwave.server.tx_apj import main

        sys.exit(main(sys.argv[2:]))

    # Do not use relative imports here; it will confuse PyInstaller
    from flockwave.server.launcher import start

    sys.exit(start())
