{
  inputs.nixpkgs.url = "https://channels.nixos.org/nixos-unstable/nixexprs.tar.zst";
  outputs =
    { self, nixpkgs }:
    let
      pkgs = nixpkgs.legacyPackages.aarch64-linux;
    in
    {
      devShells.aarch64-linux.default = pkgs.mkShell {
        packages = [
          pkgs.typescript
          pkgs.typescript-language-server
          pkgs.nodejs
          pkgs.libavif
          pkgs.imagemagick
        ];
      };
      formatter.aarch64-linux = pkgs.nixfmt-rs;
    };
}
