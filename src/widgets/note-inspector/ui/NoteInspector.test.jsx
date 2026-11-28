// Test for NoteInspector drift reduction controls
import { render, fireEvent } from "@testing-library/react";
import { NoteInspector } from "./NoteInspector";

describe("NoteInspector drift reduction interactions", () => {
  const note = {
    id: "note-1",
    pitch: "A4",
    cents: 0,
    start: 0,
    duration: 1,
    driftReduction: 20,
    drift: [0, 5, -3],
    corrected: false,
  };

  const defaultProps = {
    note,
    pitchRows: ["A4", "A#4", "B4"],
    totalDuration: 10,
    onPreview: jest.fn(),
    onCommit: jest.fn(),
    onEditStart: jest.fn(),
    onEditEnd: jest.fn(),
    onSetPitch: jest.fn(),
    onPreviewDrift: jest.fn(),
    onCommitDrift: jest.fn(),
    onSplit: jest.fn(),
    onDelete: jest.fn(),
    onCorrect: jest.fn(),
    onClose: jest.fn(),
    readOnly: false,
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  test("slider changes call onPreviewDrift", () => {
    const { getByLabelText } = render(<NoteInspector {...defaultProps} />);
    const slider = getByLabelText(/Estabilización de deriva/);
    fireEvent.change(slider, { target: { value: "30" } });
    expect(defaultProps.onPreviewDrift).toHaveBeenCalledWith(note.id, 30);
  });

  test("step button increase calls onCommitDrift with next value", () => {
    const { getAllByRole } = render(<NoteInspector {...defaultProps} />);
    // The range-step buttons have role "button"
    const stepButtons = getAllByRole("button").filter((b) =>
      b.className.includes("range-step")
    );
    // The second button is the increase button
    const increaseBtn = stepButtons[1];
    fireEvent.click(increaseBtn);
    // Starting driftReduction is 20, step increments by 5 -> 25
    expect(defaultProps.onCommitDrift).toHaveBeenCalledWith(note.id, 25);
  });
});
