"""Amova Glass: a second look for the whole platform, from Hamid's Dec 24 glass reference ("use this concept, use my
selected color palette, do not copy"). Frosted lagoon-water surfaces in his palette, no outlines, a slim icon rail when
the side panel is collapsed. Staging only, with a switch to compare it with the current look, until he says live.
CSS lives in tools/glass.css and the switch + rail script in tools/glass.js."""
import os

HERE = os.path.dirname(os.path.abspath(__file__))

def convert(s):
    css = open(os.path.join(HERE, 'glass.css'), encoding='utf-8').read()
    js = open(os.path.join(HERE, 'glass.js'), encoding='utf-8').read()
    # set the look before first paint so the page doesn't flash the other look
    early = "<script>try{if((localStorage.getItem('amova.look')||'glass')==='glass')document.documentElement.classList.add('glass')}catch(e){}</script>"
    i = s.index('</head>'); s = s[:i] + early + '<style id="glassCss">' + css + '</style>\n' + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + js + '</script>\n' + s[i:]
