/* SPIRALIS FLUIDA — wspólna logika pary suwak / pole liczbowe.
 * Wejście -> readValue (walidacja) -> synchronizacja obu kontrolek -> onChange. */
(function (global) {
    const api = global.MONOCHROME_CAD = global.MONOCHROME_CAD || {};

    function bindInputPair({ range, number, readValue, onChange }) {
        if (!range || !number) throw new Error('Nie znaleziono pary kontrolki range/number.');
        const commit = raw => {
            const value = readValue(raw);
            if (value === undefined || value === null || Number.isNaN(value)) return;
            range.value = value;
            number.value = value;
            onChange(value);
        };
        range.addEventListener('input', () => commit(range.value));
        number.addEventListener('change', () => commit(number.value));
    }

    api.controls = Object.freeze({ bindInputPair });
})(window);
