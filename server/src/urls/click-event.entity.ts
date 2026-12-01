import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'click_events' })
export class ClickEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'short_code', type: 'varchar', length: 32 })
  shortCode!: string;

  @Column({ name: 'ip_hash', type: 'varchar', length: 64 })
  ipHash!: string;

  @Column({ name: 'user_agent', type: 'text' })
  userAgent!: string;

  @Column({ type: 'text', nullable: true })
  referrer!: string | null;

  @CreateDateColumn({ name: 'clicked_at', type: 'timestamptz' })
  clickedAt!: Date;
}
