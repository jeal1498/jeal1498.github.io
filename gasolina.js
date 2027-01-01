// Calculadora de gasolina por viaje. Todo se calcula en el navegador: no se guarda ni se manda nada de lo que se escribe.
(function () {
  'use strict';
  var f = document.getElementById('gas');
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
    var rec = n('g-rec'), via = n('g-via'), rend = n('g-rend'), litro = n('g-litro'), tarifa = n('g-tarifa');
    var km = rec + via;
    var ok = km > 0 && rend > 0 && litro > 0;
    var gas = ok ? km / rend * litro : 0;
    poner('g-total', ok ? pesos(gas) : '—');
    poner('g-km', km > 0 ? km.toLocaleString('es-MX') + ' km' : '—');
    poner('g-rec-costo', ok ? pesos(rec / rend * litro) : '—');
    var q = document.getElementById('g-queda');
    if (ok && tarifa > 0) {
      q.textContent = 'De una tarifa de ' + pesos(tarifa) + ' te quedan ' + pesos(tarifa - gas) +
        ' después de gasolina (' + Math.round(gas / tarifa * 100) + ' % se va en gasolina), sin contar desgaste.';
    } else {
      q.textContent = ok ? 'Escribe la tarifa del viaje para ver cuánto te queda.' : 'Escribe los km, el rendimiento y el precio del litro.';
    }
  }
  f.addEventListener('input', calcular);
  f.addEventListener('submit', function (e) { e.preventDefault(); calcular(); });
  calcular();
})();
