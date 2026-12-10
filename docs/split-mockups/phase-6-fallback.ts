    if (new URLSearchParams(location.search).get('profile') === 'fractal-synapse') {
      const name = document.querySelector('.cooperative-name');
      name.textContent = 'Fractal Synapse';
      name.href = 'http://127.0.0.1:14325/record';
    }
