// Antes de cada archivo de tests: conecta packages/client con la demo y limpia lo pintado después de cada test.
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '../lib/client.ts';

afterEach(() => cleanup());
