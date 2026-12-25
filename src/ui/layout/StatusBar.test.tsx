import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useEngineStore } from '@/state/engineStore';
import { StatusBar } from './StatusBar';

const initial = useEngineStore.getState();
afterEach(() => useEngineStore.setState(initial, true));

describe('StatusBar', () => {
  it('warns while running audio is overloaded', () => {
    useEngineStore.setState({ status: 'running', sampleRate: 48000, overloaded: true });
    render(<StatusBar />);
    expect(screen.getByTestId('status-overload')).toHaveTextContent('Audio overloaded');
  });

  it('shows no warning when not overloaded or not running', () => {
    useEngineStore.setState({ status: 'running', overloaded: false });
    const { rerender } = render(<StatusBar />);
    expect(screen.queryByTestId('status-overload')).not.toBeInTheDocument();
    useEngineStore.setState({ status: 'suspended', overloaded: true });
    rerender(<StatusBar />);
    expect(screen.queryByTestId('status-overload')).not.toBeInTheDocument();
  });
});
