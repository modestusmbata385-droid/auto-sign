/* AUTO SIGN — polish.js
   Inaboresha muonekano wa kurasa zinazotengenezwa na app.js bila kuigusa:
   - lebo za jedwali kwa simu (data-label)
   - rangi za vitufe (Yupo/Hayupo/Lipa/Futa)
   - picha kubwa (lightbox)
   - tafsiri ya maandishi ya Kiingereza kwenda Kiswahili (zima kwa TRANSLATE=false) */
(function () {
  var TRANSLATE = true;

  var EXACT = {
    "Log out":"Toka","Sign in":"Ingia","Create account":"Fungua akaunti",
    "Teacher dashboard":"Dashibodi ya Mwalimu","Parent dashboard":"Dashibodi ya Mzazi",
    "Admin dashboard":"Dashibodi ya Msimamizi","Sign today":"Weka sahihi ya leo",
    "Student photo":"Picha ya mwanafunzi","Register and create code":"Sajili na tengeneza code",
    "My students & access codes":"Wanafunzi wangu na code za kuingia",
    "Student":"Mwanafunzi","Access code":"Code ya kuingia","Days":"Siku","Balance":"Salio",
    "Attendance":"Mahudhurio","Payment":"Malipo","Present":"Yupo","Absent":"Hayupo","Pay":"Lipa",
    "Daily activities & weekly reports":"Shughuli za kila siku na ripoti za wiki",
    "Daily activity":"Shughuli ya siku","Comment yako":"Maoni yako","Tuma comment":"Tuma maoni",
    "Hifadhi activity":"Hifadhi shughuli","Activity za hivi karibuni":"Shughuli za hivi karibuni"
  };
  var PLACEHOLDER = {
    "Email":"Barua pepe","Password":"Nenosiri","Full name":"Jina kamili",
    "Student full name":"Jina kamili la mwanafunzi","School":"Shule","Class":"Darasa"
  };
  var LONG = [
    [/Give each code only to that child.s parent\.? Codes do not change\.?/, "Mpe kila mzazi code ya mtoto wake pekee. Code haibadiliki."],
    [/AI ya picha haijaunganishwa[^]*/, "Picha zimepokelewa. Mwalimu atazisahihisha hivi karibuni."]
  ];

  function tr(text) {
    var t = text.trim();
    if (!t) return text;
    if (EXACT[t]) return text.replace(t, EXACT[t]);
    var m = t.match(/^Comments \((\d+)\)$/);
    if (m) return text.replace(t, "Maoni (" + m[1] + ")");
    for (var i = 0; i < LONG.length; i++) if (LONG[i][0].test(t)) return text.replace(t, t.replace(LONG[i][0], LONG[i][1]));
    return text;
  }

  function translate(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = w.nextNode())) {
      var p = n.parentNode && n.parentNode.nodeName;
      if (p === "SCRIPT" || p === "STYLE" || p === "TEXTAREA") continue;
      list.push(n);
    }
    list.forEach(function (node) {
      var v = tr(node.nodeValue);
      if (v !== node.nodeValue) node.nodeValue = v;
    });
    root.querySelectorAll && root.querySelectorAll("[placeholder]").forEach(function (el) {
      var ph = el.getAttribute("placeholder");
      if (PLACEHOLDER[ph]) el.setAttribute("placeholder", PLACEHOLDER[ph]);
    });
  }

  function labelTables(root) {
    root.querySelectorAll("table").forEach(function (table) {
      var heads = Array.prototype.map.call(table.querySelectorAll("thead th, tr:first-child th"), function (th) {
        return th.textContent.trim();
      });
      if (!heads.length) return;
      table.querySelectorAll("tbody tr, tr").forEach(function (row) {
        Array.prototype.forEach.call(row.children, function (cell, i) {
          if (cell.tagName === "TD" && !cell.hasAttribute("data-label")) cell.setAttribute("data-label", heads[i] || "");
        });
      });
    });
  }

  function styleButtons(root) {
    root.querySelectorAll("button").forEach(function (b) {
      if (b.dataset.styled) return;
      var t = b.textContent.trim().toLowerCase();
      if (/^(present|yupo|hudhuria)/.test(t)) b.classList.add("btn-ok");
      else if (/^(absent|hayupo|hakuhudhuria|ametoro)/.test(t)) b.classList.add("btn-bad");
      else if (/^(futa|delete|ondoa|remove)/.test(t)) b.classList.add("btn-danger");
      else if (/^(pay|lipa)/.test(t)) b.classList.add("btn-pay");
      b.dataset.styled = "1";
    });
  }

  function lightbox() {
    document.addEventListener("click", function (e) {
      var img = e.target;
      if (!img || img.tagName !== "IMG" || !document.getElementById("app").contains(img)) return;
      if (img.classList.contains("studentPhoto")) return;
      var box = document.createElement("div");
      box.className = "lightbox";
      box.innerHTML = "<span aria-label='Funga'>×</span>";
      var big = document.createElement("img");
      big.src = img.currentSrc || img.src;
      box.appendChild(big);
      box.addEventListener("click", function () { box.remove(); });
      document.addEventListener("keydown", function esc(ev) {
        if (ev.key === "Escape") { box.remove(); document.removeEventListener("keydown", esc); }
      });
      document.body.appendChild(box);
    });
  }

  var queued = false;
  function run() {
    queued = false;
    var app = document.getElementById("app");
    if (!app) return;
    if (TRANSLATE) { translate(document.querySelector("header")); translate(app); }
    labelTables(app);
    styleButtons(document.body);
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(run); } }

  document.addEventListener("DOMContentLoaded", function () {
    lightbox();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    run();
  });
})();
