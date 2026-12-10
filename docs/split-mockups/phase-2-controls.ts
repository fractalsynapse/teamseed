export function panel(title: string, children: string) { return '<section class="panel"><h2>' + title + '</h2>' + children + '</section>'; }
export function grid(...panels: string[]) { return '<div class="grid">' + panels.join('') + '</div>'; }
export function note(title: string, content: string, tone = '') {
  return '<section class="banner ' + tone + '"><h2>' + title + '</h2>' + content + '</section>';
}
export function facts(entries: [string, string | number][]) {
  return '<dl class="facts">' + entries.map(([label, value]) =>
    '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';
}
export function rows(entries: [string, string | number, string?][]) {
  return '<div class="rows">' + entries.map(([label, note, action]) =>
    '<div class="row"><div><strong>' + label + '</strong><p>' + note + '</p></div>' + (action ?? '') + '</div>').join('') + '</div>';
}
export function status(label: string, tone = '') { return '<span class="status ' + tone + '">' + label + '</span>'; }
export function field(label: string, input: string) { return '<label class="field">' + label + input + '</label>'; }
export function input(value = '', type = 'text', placeholder = '') {
  return '<input type="' + type + '" value="' + value + '" placeholder="' + placeholder + '">';
}
export function choose(label: string, options: string[], selected?: string) {
  return field(label, '<select>' + options.map((option) =>
    '<option' + (option === selected ? ' selected' : '') + '>' + option + '</option>').join('') + '</select>');
}
export function option(label: string, help: string, key: string, checked = false) {
  return '<label class="option"><input type="radio" name="' + key + '"' + (checked ? ' checked' : '') +
    '><span><strong>' + label + '</strong><small>' + help + '</small></span></label>';
}
