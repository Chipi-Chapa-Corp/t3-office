export function seatSubagents(previousSeats, subagents) {
    const seats = [...previousSeats];
    const present = new Set(subagents.map(({ id }) => id));
    for (const { id } of subagents) {
        if (seats.includes(id))
            continue;
        const vacated = seats.findIndex((sitter) => !present.has(sitter));
        seats[vacated === -1 ? seats.length : vacated] = id;
    }
    return seats;
}
