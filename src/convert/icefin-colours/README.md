# Colour tables for IceFin Player's themes

IceFin's themes hard-code some colours in their stylesheets, where no pack can reach them. Each theme has one table here that says which of those colours becomes which token. The converter reads the table and knows nothing about any single theme. It writes the change as a patch in `patches/icefin-player/`, for IceFin to take up; it never touches IceFin's repository.

- **`commit`** is the IceFin commit the table was written for.
- **`prefix`** goes before every new name (`shadow` becomes `almanacShadow`), so two themes' colours never share one.
- **`preview`** is the shared layout that comes closest, for the drawn preview.
- **`left`** names a token no pack can hold, with the reason. It stays with IceFin's own theme.
- **`styles.css`** has one line for each colour. The first line that fits a place counts:
  - `colour` is the colour as `#rrggbb`. A strength (`/ 0.3`) stays in the stylesheet.
  - `prop` and `in` narrow a line to properties and selectors that match an expression.
  - `solid` keeps a line to places where the colour has no strength, so that a white panel and a wash of white can have two names.
  - `token` is a colour the theme already has. It is refused unless it is that colour in every mode, so nothing can look different.
  - `name` is a new colour, listed as `app.icefin.<theme>.<name>` in `profiles/icefin.json`.

A colour the table lacks stops the conversion, and so does a line nothing uses. Prefer `token`: such a place follows any pack's colours, while a new name only follows a pack that knows this theme.

`unset.json` holds what IceFin draws for a colour the theme leaves out.
