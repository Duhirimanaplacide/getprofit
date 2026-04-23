# GETPROFIT Platform - Specification Document

## Project Overview
- **Name**: GETPROFIT (Sales Commission & Account Management)
- **Type**: Multi-level marketing/Investment platform
- **Core Functionality**: User registration, package purchases with profit returns, admin dashboard
- **Target Users**: Members purchasing virtual vehicle packages, System Manager

## Functional Requirements

### 1. User Registration
- Users register with: name, phone, email, password
- Registration fee: 5,000 RWF
- Payment code: 1261484 (registered under Placide)
- After payment, user receives 2,000 RWF bonus in account

### 2. Package System (Virtual Vehicles)
| Package | Price | Profit | Duration |
|---------|-------|--------|-----------|
| Vehicle A | 5,000 RWF | 7,000 RWF | 3 days |
| Vehicle B | 10,000 RWF | 15,000 RWF | 3 days |
| Vehicle C | 20,000 RWF | 32,000 RWF | 3 days |
| Vehicle D | 30,000 RWF | 48,000 RWF | 3 days |
| Vehicle E | 35,000 RWF | 56,000 RWF | 3 days |
| Vehicle F | 50,000 RWF | 80,000 RWF | 3 days |

### 3. Payment System
- All payments made using code: 1261484
- Account holder name: Placide
- Users upload payment proof after transfer

### 4. Admin Dashboard (System Manager)
- View all registered users
- View packages purchased by each user
- View payment history/status

## Data Models

### User
- id, name, phone, email, password, balance, bonus_received, created_at

### Package
- id, name, price, profit_amount, duration_days

### UserPackage
- id, user_id, package_id, purchase_date, status, profit_paid

### Payment
- id, user_id, amount, payment_code, proof_image, status, created_at

## UI Pages
1. Landing Page - Platform info
2. Register Page - User signup
3. Login Page - User login
4. Dashboard - User balance, packages, purchase options
5. Admin Dashboard - All users, packages, payments

## Acceptance Criteria
- [ ] Users can register and pay 5,000 RWF registration fee
- [ ] After payment, users receive 2,000 RWF bonus
- [ ] Users can purchase packages and see profits calculated
- [ ] Admin can view all users, their packages, and payments
- [ ] All payments use code 1261484