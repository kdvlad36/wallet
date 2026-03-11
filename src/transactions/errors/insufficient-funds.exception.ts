import { HttpException, HttpStatus } from '@nestjs/common';

export class InsufficientFundsException extends HttpException {
  constructor(userId: string, currency: string) {
    super(
      {
        code: 'INSUFFICIENT_FUNDS',
        message: `Insufficient funds for user ${userId} in ${currency}`,
      },
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}
