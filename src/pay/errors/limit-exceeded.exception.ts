import { HttpException, HttpStatus } from '@nestjs/common';

export class LimitExceededException extends HttpException {
  constructor(userId: string, currency: string) {
    super(
      {
        code: 'LIMIT_EXCEEDED',
        message: `Daily charge limit exceeded for user ${userId} in ${currency}`,
      },
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}
