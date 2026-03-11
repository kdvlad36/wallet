import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { databaseConfig } from './config/database.config';
import { PayModule } from './pay/pay.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'mysql',
      ...databaseConfig,
      autoLoadEntities: true,
      synchronize: process.env.NODE_ENV !== 'production',
    }),
    PayModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
