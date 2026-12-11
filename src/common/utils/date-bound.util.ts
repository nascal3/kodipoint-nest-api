import { BadRequestException } from '@nestjs/common';
import { Temporal } from '@js-temporal/polyfill';

export function parseUtcDateBound(
  value: string | undefined,
  exclusiveNextDay: boolean,
): Temporal.Instant | undefined {
  if (!value) {
    return undefined;
  }

  try {
    let date = Temporal.PlainDate.from(value.slice(0, 10));

    if (exclusiveNextDay) {
      date = date.add({ days: 1 });
    }

    return date.toZonedDateTime('UTC').toInstant();
  } catch {
    throw new BadRequestException(`Invalid date: ${value}`);
  }
}
