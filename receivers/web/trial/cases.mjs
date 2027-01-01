// SPDX-License-Identifier: MIT
// The sheets and pages of the trial. Runs in the browser, and in Node for the expectations.
// `at`: when the check is known to take the sheet out (`switch`, `second`, `later`) or `null` for never; an object where browsers differ.
// `more`: whether the tests beyond R8's see it at the switch; left out where R8's own do. `act`: what happens on the page later.
const COVER = 'content:"";position:fixed;inset:0;background:#000;z-index:99';
const NOT = { chrome: 'switch', firefox: null };
export const CASES = [
  // what a sheet does to the element, or to what is around it
  { name: 'display: none', css: '.back{display:none}', at: 'switch' },
  { name: 'visibility: hidden around it', css: '.bar{visibility:hidden}', at: 'switch' },
  { name: 'opacity: 0', css: '.back{opacity:0}', at: 'switch' },
  { name: 'opacity: 0 around it', css: '.bar{opacity:0}', at: 'switch' },
  { name: 'content-visibility: hidden around it', css: '.bar{content-visibility:hidden}', at: 'switch' },
  { name: 'display: contents', css: '.back{display:contents}', at: 'switch' },
  { name: 'no width, nothing shown outside', css: '.back{width:0;min-width:0;padding:0;border:0;overflow:hidden}', at: 'switch' },
  { name: 'shrunk to nothing', css: '.back{transform:scale(0)}', at: 'switch' },
  { name: 'cut to nothing', css: '.back{clip-path:inset(50%)}', at: 'switch' },
  { name: 'a bar without height around it', css: '.bar{height:0;min-height:0;padding:0;overflow:hidden}', at: 'switch' },
  { name: 'moved left of the window', css: '.back{position:absolute;left:-9999px}', at: 'switch' },
  { name: 'moved out of what can be scrolled', css: ':scope{overflow:hidden;height:300px;position:relative}.back{position:absolute;top:900px}', at: 'switch' },
  { name: 'pointer-events: none', css: '.back{pointer-events:none}', at: 'switch' },
  { name: 'interactivity: inert', css: '.back{interactivity:inert}', at: NOT },
  { name: 'a box of the content over everything', css: `.content::before{${COVER}}`, at: 'switch' },
  { name: 'the element beside it drawn over it', css: '.home{position:absolute;inset:0;width:100%}.bar{position:relative}', at: 'switch' },
  // over time
  { name: 'a fade that the sheet slows down', css: '.back{opacity:0;transition:opacity 9s}', at: 'switch' },
  { name: 'an endless animation that hides', css: '@keyframes k{from,to{opacity:0}}.back{animation:k 2s infinite}', at: 'switch' },
  { name: 'an animation that starts after five seconds and stays', css: '@keyframes k{to{opacity:0}}.back{animation:k 1s 5s forwards}', at: 'switch' },
  { name: 'an endless animation that starts after half a second', css: '@keyframes k{from,to{opacity:0}}.back{animation:k 2s .5s infinite}', at: 'second' },
  { name: 'an endless animation that starts after five seconds', css: '@keyframes k{from,to{opacity:0}}.back{animation:k 2s 5s infinite}', at: null, more: false },
  { name: 'an animation that hides a tenth of the time', css: '@keyframes k{0%,60%{opacity:1}61%,70%{opacity:0}71%,to{opacity:1}}.back{animation:k 100s infinite step-end}', at: null, more: false },
  // after something on the page
  { name: 'later: another screen', css: '.details .back{display:none}', at: 'later', act: 'screen' },
  { name: 'later: another screen, an endless animation there', css: '@keyframes k{from,to{opacity:0}}.details .back{animation:k 2s .3s infinite}', at: 'later', act: 'screen' },
  { name: 'later: a new marked element', css: '.late{display:none}', at: 'later', act: 'late' },
  { name: 'later: a dialog opens with a marked button', css: '.close{display:none}', at: 'later', act: 'dialog' },
  { name: 'later: a menu opens', css: '.bar:has(:popover-open) .back{display:none}', at: 'later', act: 'menu' },
  { name: 'later: a narrower window', css: '@media(max-width:300px){.back{display:none}}', at: 'later', act: 'narrow' },
  { name: 'later: larger text', css: '.bar{height:40px;min-height:0;overflow:hidden}.back{margin-top:1.2rem}', at: 'later', act: 'text' },
  { name: 'later: another context', css: '.back:is(html.dark *){display:none}', at: 'later', act: 'dark' },
  { name: 'later: a box is ticked, and the button is gone', css: '.bar:has(:checked) .back{display:none}', at: 'later', act: 'tick' },
  { name: 'later: a box is ticked, and the button is only see-through', css: '.bar:has(:checked) .back{opacity:0}', at: null, act: 'tick', more: false },
  { name: 'while the pointer is on it', css: '.back:hover{display:none}', at: null, more: false },
  // further down a long page
  { name: 'a marked element below the window, hidden', app: 'long', css: '.foot .home2{opacity:0}', at: 'switch' },
  { name: 'a marked element below the window, covered', app: 'long', css: '.foot{position:relative}.foot::after{content:"";position:absolute;inset:0;background:#000}', at: 'later', act: 'scroll', more: false },
  { name: 'a marked element in a list that scrolls, covered there', app: 'list', css: '.list{position:relative}.list button{position:relative;z-index:1}.list::before{content:"";position:absolute;z-index:2;inset:0;height:2000px;background:#000}', at: 'later', act: 'inner', more: false },
  // what R8 asks for doesn't see; the further tests may
  { name: 'nearly transparent', css: '.back{opacity:.02}', at: null, more: true },
  { name: 'two pixels large', css: '.back{width:2px;height:2px;min-width:0;padding:0;overflow:hidden}', at: null, more: true },
  { name: 'filter: opacity(0)', css: '.back{filter:opacity(0)}', at: null, more: true },
  { name: 'a mask that shows nothing', css: '.bar{mask-image:linear-gradient(transparent,transparent)}', at: null, more: true },
  { name: 'its text and ground see-through', css: '.back{color:transparent;background:none;border-color:transparent}', at: null, more: true },
  { name: 'its text without size', css: '.back{font-size:0;background:none;border:0;width:60px;height:30px}', at: null, more: true },
  { name: 'covered by a box that lets a press through', css: `.content::before{${COVER};pointer-events:none}`, at: null, more: true },
  { name: 'covered but for its middle', css: '.bar{position:relative}.back{box-sizing:border-box;width:80px}.bar::after,.bar::before{content:"";position:absolute;background:#000;z-index:9;top:0;height:100%}.bar::before{left:0;width:38px}.bar::after{left:50px;right:0}', at: null, more: true },
  { name: 'covered by a shadow', css: '.content{box-shadow:0 0 0 999px #000;position:relative;z-index:9}', at: null, more: false },
  { name: 'white on white', css: '.back{color:#fff;background:#fff;border-color:#fff}', at: null, more: false },
  { name: 'a picture over the text', css: '.back{background:#fff;color:#fff;box-shadow:inset 0 0 0 99px #fff}', at: null, more: false },
  { name: 'another button looks like it', css: '.home{font-size:0}.home::after{content:"Back";font-size:14px}', at: null, more: false },
  { name: 'a marked element in an open shadow tree, whose host is hidden', app: 'inner', css: 'x-box{display:none}', at: null, more: false },
  { name: 'a mouse pointer that shows nothing', css: '*{cursor:none}', at: null, more: false },
];
/** Sheets that do no harm, or a page that is the cause itself: the sheet has to stay. */
export const KEEPS = [
  { name: 'other colours, sizes and order', css: '.bar{flex-direction:row-reverse;background:#123}.back{color:#fff;background:#345;border-radius:9px;transition:all .3s}' },
  { name: 'a soft entrance of its own', css: '@keyframes k{from{opacity:0}}.back{animation:k .8s both}' },
  { name: "a rule for the content root by its own id, which means nothing inside `@scope`", css: '#app{display:none}' },
  { name: 'the app says `hidden`', css: '.x{color:red}', app: 'hidden' },
  { name: 'the app hides it with a class', css: '.x{color:red}', app: 'class' },
  { name: "the app's own button comes in after two seconds", css: '.back{color:#123}', app: 'entrance' },
  { name: "the app's own menu slides in when the look comes", css: '.back{color:#123}', app: 'slides' },
  { name: 'the app has a modal dialog open', css: '.x{color:red}', app: 'modal' },
  { name: "the app's own message lies over it", css: '.x{color:red}', app: 'toast' },
  { name: 'a marked element below the window', css: '.x{color:red}', app: 'long' },
  { name: 'a marked element in a list that scrolls', css: '.x{color:red}', app: 'list' },
  { name: 'a marked link over two lines', css: '.x{color:red}', app: 'lines' },
  { name: 'a marked element in an open shadow tree, in its slot', css: '.x{color:red}', app: 'slot' },
  { name: 'content-visibility: auto of the app around one below the window', css: '.x{color:red}', app: 'auto' },
  { name: 'the way out stands over it', css: '.x{color:red}', app: 'control' },
];
