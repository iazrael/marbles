// Both the private preview and the default release use the same game shell.
export function splitPage(html, {official=false}={}) {
  return html
    .replace('野生球台 · 雨后温室</title>', '雨后温室 · 双珠共鸣</title>')
    .replace('./src/boot.js', './prototype/boot.js')
    .replace('三颗银球，三盏花灯。在雨后的温室里种下会改变球路的机关。', '击碎花灯，让银球和露珠一同点亮机心。')
    .replace('最后一拍', '双珠共鸣')
    .replace('练习 · 不计分', official?'不计分':'试玩 · 不计分')
    .replace('按住蓄力', official?'开球':'试一球')
    .replace('<span class="meter"><i></i></span>', '')
    .replace('松开发射', '')
    .replace('点亮三盏花灯', '')
    .replace('data-phase="loading"', 'data-phase="loading" data-drill'+(official?' data-three-ball="./three-ball/"':''))
    .replace('<div id="mission">', '<div id="mission" hidden>');
}
