// Calculadora de costo por km. Todo se calcula en el navegador: no se guarda ni se manda nada de lo que se escribe.
(function () {
  'use strict';
  var META_CHECA = 10; // meta por km de fábrica en Checa (Parser/Prefs)
  var f = document.getElementById('calc');
  if (!f) return;
  function n(id) {
    var el = document.getElementById(id);
    var v = el ? parseFloat(String(el.value).replace(',', '.')) : NaN;
    return isFinite(v) && v > 0 ? v : 0;
  }
  function pesos(v) {
    return '$' + v.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function poner(id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; }

  function calcular() {
    var rend = n('c-rend'), litro = n('c-litro');
    var gas = rend > 0 ? litro / rend : 0;

    // Gastos por km: costo entre cada cuántos km (como «Tu auto › Desgaste» en la app).
    var porKm = 0;
    ['lla', 'ace', 'fre', 'ser'].forEach(function (k) {
      var c = n('c-' + k + '-c'), cada = n('c-' + k + '-k');
      if (c > 0 && cada > 0) porKm += c / cada;
    });
    // Gastos fijos: al año (o al mes × 12) entre los km que haces al año.
    var kmAnio = n('c-kmanio') || 40000;
    var anual = n('c-seg') + n('c-tram') + n('c-men') * 12;
    var fijos = anual / kmAnio;

    var total = gas + porKm + fijos;
    var hay = rend > 0 && litro > 0;
    poner('r-total', hay ? pesos(total) : '—');
    poner('r-gas', hay ? pesos(gas) : '—');
    poner('r-desg', pesos(porKm));
    poner('r-fijos', pesos(fijos));
    poner('r-10', hay ? pesos(total * 10) : '—');

    var quiere = n('c-quiere');
    var meta = document.getElementById('r-meta');
    meta.className = 'meta';
    if (!hay) {
      meta.textContent = 'Escribe cuántos km por litro da tu auto y el precio del litro.';
    } else if (quiere > 0) {
      meta.textContent = 'Para que te queden ' + pesos(quiere) + ' por km, pide al menos ' + pesos(total + quiere) +
        ' por km a cada viaje, contando la recogida.';
    } else if (total >= META_CHECA) {
      meta.className = 'meta aviso';
      meta.textContent = 'Tu km cuesta más que la meta de fábrica de Checa (' + pesos(META_CHECA) +
        ' por km). Con esa meta no te quedaría nada: sube tu meta por km.';
    } else {
      meta.textContent = 'Con la meta de fábrica de Checa, ' + pesos(META_CHECA) + ' por km, te quedan ' +
        pesos(META_CHECA - total) + ' por cada km después de estos gastos.';
    }
  }
  f.addEventListener('input', calcular);
  f.addEventListener('submit', function (e) { e.preventDefault(); calcular(); });
  calcular();
})();
